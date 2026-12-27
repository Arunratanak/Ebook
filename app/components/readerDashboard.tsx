"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { readProgress, readStored, saveProgress, useStoredValue, writeStored } from "../lib/storage";
import { bookHref, isLocalId, type Book } from "../lib/types";

// foliate-js is vendored in public/foliate-js (it is not an npm package), so
// it is loaded at runtime from the public URL. The import below is marked
// webpackIgnore/turbopackIgnore so the bundler leaves that URL alone.
const FOLIATE_VIEW_MODULE: string = "/foliate-js/view.js";

const PREV_KEYS = new Set(["ArrowLeft", "ArrowUp", "PageUp"]);
const NEXT_KEYS = new Set(["ArrowRight", "ArrowDown", "PageDown"]);

const THEME_KEY = "folio:theme";
const TEXT_SIZE_KEY = "folio:text-size";

const themes = {
  dark: { label: "Dark", text: "#eadfe8", background: "#1a0b1b", link: "#f3a3da", scheme: "dark" },
  sepia: { label: "Sepia", text: "#43321f", background: "#f4ead5", link: "#8a4b14", scheme: "light" },
  light: { label: "Light", text: "#241a24", background: "#fdfcfd", link: "#7c2f8f", scheme: "light" },
} as const;

type ThemeName = keyof typeof themes;

/** Percentages of the book's own text size. */
const textSizes = [80, 90, 100, 115, 130, 150, 175];
const DEFAULT_TEXT_SIZE = 115;

type TocItem = { label?: string; href?: string; subitems?: TocItem[] | null };

type FoliateView = HTMLElement & {
  book: { toc?: TocItem[] | null };
  renderer: HTMLElement & { setStyles?(css: string): void };
  open(file: File): Promise<void>;
  init(options: { lastLocation?: string; showTextStart?: boolean }): Promise<void>;
  close(): void;
  goLeft(): Promise<void>;
  goRight(): Promise<void>;
  goTo(target: string): Promise<unknown>;
  goToFraction(fraction: number): Promise<void>;
};

type RelocateDetail = {
  cfi?: string;
  fraction?: number;
  tocItem?: { label?: string; href?: string } | null;
};

type ReaderStatus = "loading" | "ready" | "error";

async function isPdf(file: File): Promise<boolean> {
  return (await file.slice(0, 5).text()) === "%PDF-";
}

function parseTheme(value: string | null | undefined): ThemeName {
  return value && Object.hasOwn(themes, value) ? (value as ThemeName) : "dark";
}

function parseTextSize(value: string | null | undefined): number {
  return textSizes.includes(Number(value)) ? Number(value) : DEFAULT_TEXT_SIZE;
}

function bookStyles(themeName: ThemeName, textSize: number): string {
  const theme = themes[themeName];
  return `
    html {
      color-scheme: ${theme.scheme};
      color: ${theme.text} !important;
      background: ${theme.background} !important;
      font-size: ${textSize}% !important;
    }
    body { font-family: Georgia, serif; }
    body, body * {
      color: inherit !important;
      background-color: transparent !important;
    }
    a:any-link { color: ${theme.link} !important; }
    p, li, blockquote, dd { line-height: 1.6; }
    img, svg { max-width: 100%; }
    pre { white-space: pre-wrap !important; }
  `;
}

function flattenToc(items: TocItem[] | null | undefined, depth = 0): { label: string; href: string }[] {
  return (items ?? []).flatMap((item) => [
    ...(item.href ? [{ label: `${"  ".repeat(depth)}${item.label?.trim() || "Untitled"}`, href: item.href }] : []),
    ...flattenToc(item.subitems, depth + 1),
  ]);
}

// Shares one in-flight download per book, because React Strict Mode runs
// effects twice in development.
const pendingFiles = new Map<string, Promise<Blob>>();

function loadBookFile(id: string): Promise<Blob> {
  const existing = pendingFiles.get(id);
  if (existing) return existing;

  const pending = fetch(`/api/books/${id}/epub`).then(async (response) => {
    if (!response.ok) {
      const data = (await response.json().catch(() => null)) as { error?: string } | null;
      throw new Error(data?.error ?? "The book could not be downloaded");
    }
    return response.blob();
  });
  pendingFiles.set(id, pending);
  const forget = () => pendingFiles.delete(id);
  pending.then(forget, forget);
  return pending;
}

// Links to other sites open in a new tab. Anything else that leaves the book,
// such as a javascript: link, is ignored.
function handleExternalLink(event: Event) {
  event.preventDefault();
  const { href_: href } = (event as CustomEvent<{ href_: string }>).detail;
  if (/^https?:/i.test(href)) window.open(href, "_blank", "noopener,noreferrer");
}

type ReaderDashboardProps = {
  book: Book;
  /** The book itself, for files opened from this device. */
  file?: File;
};

export default function ReaderDashboard({ book, file: localFile }: ReaderDashboardProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<FoliateView | null>(null);
  const [status, setStatus] = useState<ReaderStatus>("loading");
  const [errorMessage, setErrorMessage] = useState("");
  const [fraction, setFraction] = useState(0);
  const [chapter, setChapter] = useState<{ label?: string; href?: string } | null>(null);
  // PDFs and comics have fixed pages, so their text cannot be resized.
  const [resizable, setResizable] = useState(true);
  const [toc, setToc] = useState<{ label: string; href: string }[]>([]);

  const themeName = parseTheme(useStoredValue(THEME_KEY));
  const textSize = parseTextSize(useStoredValue(TEXT_SIZE_KEY));
  const sizeIndex = textSizes.indexOf(textSize);

  // The server creates a new book object on every navigation, so depend on
  // its values to avoid reopening the same book.
  const { id, title, author, coverUrl, readable } = book;

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    let cancelled = false;
    let opened = false;
    let view: FoliateView | null = null;

    const handleRelocate = (event: Event) => {
      const detail = (event as CustomEvent<RelocateDetail>).detail;
      const position = detail.fraction ?? 0;
      setFraction(position);
      setChapter(detail.tocItem ?? null);
      if (opened && detail.cfi) {
        saveProgress({
          book: { id, title, author, coverUrl, readable },
          location: detail.cfi,
          fraction: position,
        });
      }
    };

    const handleKeydown = (event: KeyboardEvent) => {
      // Let the slider and menus keep their native arrow-key behaviour.
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
      if (PREV_KEYS.has(event.key)) {
        event.preventDefault();
        void viewRef.current?.goLeft();
      } else if (NEXT_KEYS.has(event.key)) {
        event.preventDefault();
        void viewRef.current?.goRight();
      }
    };

    // Key events inside a section's iframe do not reach the parent window,
    // so each newly loaded section document needs its own listener.
    const handleLoad = (event: Event) => {
      const { doc } = (event as CustomEvent<{ doc: Document }>).detail;
      doc.addEventListener("keydown", handleKeydown);
    };

    const start = async () => {
      try {
        const [file] = await Promise.all([
          // foliate-js detects some formats from the file name.
          localFile ?? loadBookFile(id).then((blob) => new File([blob], `${id}.epub`)),
          import(/* webpackIgnore: true */ /* turbopackIgnore: true */ FOLIATE_VIEW_MODULE),
        ]);
        if (cancelled) return;

        view = document.createElement("foliate-view") as FoliateView;
        view.addEventListener("relocate", handleRelocate);
        view.addEventListener("load", handleLoad);
        view.addEventListener("external-link", handleExternalLink);
        stage.append(view);
        viewRef.current = view;

        await view.open(file);
        if (cancelled) return;
        view.renderer.setStyles?.(
          bookStyles(parseTheme(readStored(THEME_KEY)), parseTextSize(readStored(TEXT_SIZE_KEY))),
        );
        setResizable(Boolean(view.renderer.setStyles));
        // A file could come from anywhere, so scripts inside it must not run.
        // PDFs are exempt: foliate-js draws their pages itself, on a canvas,
        // and browsers hide canvases where scripts are off.
        if (localFile && !(await isPdf(localFile))) view.renderer.setAttribute("no-scripts", "");
        setToc(flattenToc(view.book.toc));

        // open() only parses the book. init() renders the saved place, or the
        // start of the text for a new book.
        opened = true;
        const lastLocation = readProgress(id)?.location;
        await view.init(lastLocation ? { lastLocation } : { showTextStart: true });
        if (cancelled) return;
        setStatus("ready");
      } catch (error) {
        if (cancelled) return;
        console.error("Error opening book:", error);
        setErrorMessage(error instanceof Error ? error.message : "This book could not be opened");
        setStatus("error");
      }
    };

    window.addEventListener("keydown", handleKeydown);
    void start();

    return () => {
      cancelled = true;
      window.removeEventListener("keydown", handleKeydown);
      viewRef.current = null;
      view?.close();
      view?.remove();
    };
  }, [id, title, author, coverUrl, readable, localFile]);

  useEffect(() => {
    if (status === "ready") viewRef.current?.renderer.setStyles?.(bookStyles(themeName, textSize));
  }, [status, themeName, textSize]);

  const isReady = status === "ready";
  const percent = Math.round(fraction * 100);
  const chapterHref = toc.some((item) => item.href === chapter?.href) ? chapter?.href : "";

  return (
    <div className="reader">
      <header className="reader__header">
        <Link href={isLocalId(id) ? "/saved" : bookHref(book)} className="search-back" aria-label={`Close ${title}`}>
          <span aria-hidden="true">←</span>
          Close
        </Link>
        <h1 className="reader__title" title={title}>
          {title}
        </h1>

        <div className="reader__settings">
          {toc.length > 0 && (
            <select
              aria-label="Go to chapter"
              className="search-form__select reader__chapters"
              value={chapterHref}
              disabled={!isReady}
              onChange={(event) => void viewRef.current?.goTo(event.target.value)}
            >
              {!chapterHref && <option value="">Contents</option>}
              {toc.map((item, index) => (
                <option key={index} value={item.href}>
                  {item.label}
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="Theme"
            className="search-form__select"
            value={themeName}
            onChange={(event) => writeStored(THEME_KEY, event.target.value)}
          >
            {Object.entries(themes).map(([name, { label }]) => (
              <option key={name} value={name}>
                {label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="reader__size"
            aria-label="Decrease text size"
            disabled={!resizable || sizeIndex === 0}
            onClick={() => writeStored(TEXT_SIZE_KEY, String(textSizes[sizeIndex - 1]))}
          >
            A−
          </button>
          <button
            type="button"
            className="reader__size"
            aria-label="Increase text size"
            disabled={!resizable || sizeIndex === textSizes.length - 1}
            onClick={() => writeStored(TEXT_SIZE_KEY, String(textSizes[sizeIndex + 1]))}
          >
            A+
          </button>
        </div>
      </header>

      <div className="reader__stage" style={{ background: themes[themeName].background }}>
        <div ref={stageRef} className="reader__view" />
        {!isReady && (
          <div className="reader__overlay" role={status === "error" ? "alert" : "status"}>
            {status === "error" ? errorMessage : "Opening book..."}
          </div>
        )}
      </div>

      <footer className="reader__footer">
        <button
          type="button"
          onClick={() => void viewRef.current?.goLeft()}
          disabled={!isReady}
          className="reader__nav"
          aria-label="Previous page"
        >
          ‹
        </button>

        <div className="reader__progress">
          <input
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={fraction}
            onChange={(event) => void viewRef.current?.goToFraction(Number(event.target.value))}
            disabled={!isReady}
            aria-label="Reading position"
          />
          <p className="reader__status">
            {chapter?.label ? `${chapter.label.trim()} · ` : ""}
            {percent}%
          </p>
        </div>

        <button
          type="button"
          onClick={() => void viewRef.current?.goRight()}
          disabled={!isReady}
          className="reader__nav"
          aria-label="Next page"
        >
          ›
        </button>
      </footer>
    </div>
  );
}

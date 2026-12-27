"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { drawMark, drawSearchResult, getLineBoxes } from "../lib/drawMark";
import {
  createItemId,
  getNotesKey,
  readNotes,
  saveNotes,
  useMarker,
  useNotes,
  type Highlight,
  type NoteItem,
} from "../lib/notes";
import {
  bookStyles,
  getColors,
  marginOptions,
  readReaderSettings,
  updateReaderSettings,
  useReaderSettings,
  type ReaderSettings,
} from "../lib/readerSettings";
import { readProgress, readStored, saveProgress, useStoredValue, writeStored } from "../lib/storage";
import { bookHref, isLocalId, type Book } from "../lib/types";
import BookSearchPanel, { type BookSearch, type SearchGroup } from "./bookSearchPanel";
import DictionaryPanel from "./dictionaryPanel";
import MarkMenu, { type MarkMenuPosition } from "./markMenu";
import NotebookPanel from "./notebookPanel";
import ReaderSettingsPanel from "./readerSettingsPanel";

// foliate-js is vendored in public/foliate-js (it is not an npm package), so
// it is loaded at runtime from the public URL. The import below is marked
// webpackIgnore/turbopackIgnore so the bundler leaves that URL alone.
const FOLIATE_VIEW_MODULE: string = "/foliate-js/view.js";
const FOLIATE_CFI_MODULE: string = "/foliate-js/epubcfi.js";

const PREV_KEYS = new Set(["ArrowLeft", "ArrowUp", "PageUp"]);
const NEXT_KEYS = new Set(["ArrowRight", "ArrowDown", "PageDown"]);

const SETTINGS_PANEL_ID = "reader-settings";
const NOTEBOOK_PANEL_ID = "reader-notebook";
const SEARCH_PANEL_ID = "reader-search";
const TOOLBAR_KEY = "folio:reader-toolbar";
const TOOLBAR_HIDDEN = "hidden";
const ZOOM_KEY = "folio:page-zoom";
/** Sizes for fixed pages, compared to fitting the screen. */
const zoomLevels = [1, 1.25, 1.5, 2, 2.5, 3, 4];

/** How far one press of an up or down arrow scrolls, in pixels. */
const ARROW_SCROLL = 120;
/** A pause this long means the reader started a new scroll, in milliseconds. */
const WHEEL_PAUSE = 250;
/** How long settings must stay the same before the place is restored, in milliseconds. */
const SETTLE_DELAY = 300;
/** How long a selection must stay the same before its menu shows, in milliseconds. */
const SELECTION_DELAY = 250;
/** Narrower than this, menus are docked at the bottom and panels close after use. */
const SMALL_SCREEN = 768;
/** Room to leave for each menu, in pixels. */
const MENU_WIDTH = 340;
const SELECTION_MENU_HEIGHT = 120;
const EDIT_MENU_HEIGHT = 260;
const BOOKMARK_TEXT_LENGTH = 140;
const MAX_SEARCH_RESULTS = 500;
/** Longer selections are not words or short phrases. */
const MAX_LOOKUP_LENGTH = 40;

type TocItem = { label?: string; href?: string; subitems?: TocItem[] | null };

type ParsedBook = {
  toc?: TocItem[] | null;
  rendition?: { layout?: string; spread?: string };
  /** Comics have no createDocument, because there is no text to search. */
  sections: { createDocument?: unknown }[];
  /** Only for PDFs, which are searched in their own way. */
  searchMatcher?: unknown;
  /** Only for PDFs: true once a search has come across any text. */
  hasText?: boolean;
};

type FoliateModule = { makeBook(file: File): Promise<ParsedBook> };

/** Compares and shortens EPUB CFIs, which are exact places in a book. */
type CfiModule = {
  compare(a: string, b: string): number;
  collapse(cfi: string, toEnd?: boolean): string;
};

type FoliateRenderer = HTMLElement & {
  /** Missing for PDFs and comics, which have fixed pages. */
  setStyles?(css: string): void;
  // The visible part of the chapter and its full length, in pixels.
  start: number;
  end: number;
  viewSize: number;
  goTo(target: unknown): Promise<void>;
  getContents(): { doc: Document; index?: number }[];
};

/** foliate-js identifies annotations by their CFI, as "value". */
type DrawnMark = { value: string; mark: Highlight };

type SearchStep = "done" | { progress: number } | (SearchGroup & { index: number });

type FoliateView = HTMLElement & {
  language?: { locale?: Intl.Locale };
  /** Searches the book and marks the results on its pages. */
  search(options: { query: string; draw: (rects: Iterable<DOMRect>) => SVGElement }): AsyncIterable<SearchStep>;
  clearSearch(): void;
  book: ParsedBook;
  renderer: FoliateRenderer;
  lastLocation?: { cfi?: string; range?: Range | null } | null;
  /** Draws an annotation, through a draw-annotation event, if its chapter is open. */
  addAnnotation(annotation: DrawnMark): Promise<unknown>;
  deleteAnnotation(annotation: { value: string }): Promise<unknown>;
  getCFI(index: number, range?: Range): string;
  getProgressOf(index: number, range: Range): { tocItem?: { label?: string } | null };
  deselect(): void;
  resolveNavigation(target: string): unknown;
  open(book: ParsedBook): Promise<void>;
  init(options: { lastLocation?: string; showTextStart?: boolean }): Promise<void>;
  close(): void;
  prev(distance?: number): Promise<void>;
  next(distance?: number): Promise<void>;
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

/** The menu for a new selection, or for a highlight that was tapped. */
type OpenMenu = { position: MarkMenuPosition } & (
  | { type: "selection"; cfi: string; text: string; chapter: string }
  | { type: "edit"; itemId: string }
);

type PanelName = "settings" | "notebook" | "search" | "dictionary";

type ReaderStatus = "loading" | "ready" | "error";

async function isPdf(file: File): Promise<boolean> {
  return (await file.slice(0, 5).text()) === "%PDF-";
}

function parseZoom(value: string | null | undefined): number {
  return zoomLevels.includes(Number(value)) ? Number(value) : 1;
}

/** Changes whenever the pages have to be laid out again. */
function getLayoutKey(settings: ReaderSettings, toolbarHidden: boolean): string {
  return JSON.stringify([settings, toolbarHidden]);
}

/** Applies the settings to a book that is open. */
function applySettings({ renderer }: FoliateView, settings: ReaderSettings) {
  if (!renderer.setStyles) return;
  const { gap, lineWidth } = marginOptions[settings.margins];
  renderer.setStyles(bookStyles(settings));
  renderer.setAttribute("flow", settings.scrolled ? "scrolled" : "paginated");
  renderer.setAttribute("max-column-count", String(settings.columns));
  renderer.setAttribute("gap", gap);
  // Last, because this is the one that makes foliate-js lay the page out again.
  renderer.setAttribute("max-inline-size", lineWidth);
}

/** Next to the marked text if there is room, or null for the bottom of the page. */
function getMenuPosition(stage: HTMLElement, range: Range, menuHeight: number): MarkMenuPosition {
  const frame = range.startContainer.ownerDocument?.defaultView?.frameElement;
  const area = stage.getBoundingClientRect();
  // Phones show their own menu next to the text.
  if (!frame || area.width < SMALL_SCREEN || window.matchMedia("(pointer: coarse)").matches) return null;

  const offset = frame.getBoundingClientRect();
  // Fixed pages can be scaled to fit the screen.
  const scale = offset.width / ((frame as HTMLElement).offsetWidth || offset.width);
  const visible = getLineBoxes(range)
    .map(({ left, top, right, bottom }) => ({
      left: left * scale + offset.left - area.left,
      top: top * scale + offset.top - area.top,
      right: right * scale + offset.left - area.left,
      bottom: bottom * scale + offset.top - area.top,
    }))
    .filter((line) => line.right > 0 && line.left < area.width);
  const first = visible[0];
  const last = visible.at(-1);
  if (!first || !last) return null;

  const place = (line: typeof first) => {
    const center = (line.left + line.right) / 2;
    return Math.max(12, Math.min(area.width - MENU_WIDTH - 12, center - MENU_WIDTH / 2));
  };
  if (first.top > menuHeight) return { left: place(first), bottom: area.height - first.top + 10 };
  if (last.bottom + menuHeight < area.height) return { left: place(last), top: last.bottom + 10 };
  return null;
}

/** Which ends of the chapter are in view, when scrolling. */
function chapterEdges({ start, end, viewSize }: FoliateRenderer) {
  return { atStart: start <= 2, atEnd: viewSize - end <= 2 };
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
  const [fixedPages, setFixedPages] = useState(false);
  const [canSearch, setCanSearch] = useState(true);
  const [toc, setToc] = useState<{ label: string; href: string }[]>([]);
  const [openPanel, setOpenPanel] = useState<PanelName | null>(null);
  const [lookup, setLookup] = useState({ word: "", language: "en" });
  const [search, setSearch] = useState<BookSearch | null>(null);
  // Counts searches, so that an old one can tell it has been replaced.
  const searchCountRef = useRef(0);
  const runningSearchRef = useRef<Promise<void>>(Promise.resolve());
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const [message, setMessage] = useState("");
  const [cfiTools, setCfiTools] = useState<CfiModule | null>(null);
  const [pageCfi, setPageCfi] = useState<string>();
  const [edges, setEdges] = useState({ atStart: false, atEnd: false });
  // Changed to open the book again, which is how fixed pages are laid out anew.
  const [openCount, setOpenCount] = useState(0);
  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  const notebookButtonRef = useRef<HTMLButtonElement>(null);

  // foliate-js can slip back a page when the layout changes. This remembers
  // the real place, and where the page ended up after it was last restored.
  const placeRef = useRef<{ cfi?: string; restoredAt?: string; changing: boolean }>({ changing: false });
  const appliedLayoutRef = useRef("");

  const settings = useReaderSettings();
  const toolbarHidden = useStoredValue(TOOLBAR_KEY) === TOOLBAR_HIDDEN;
  const zoom = parseZoom(useStoredValue(ZOOM_KEY));
  const hideButtonRef = useRef<HTMLButtonElement>(null);
  const scrolling = settings.scrolled && !fixedPages;

  // The server creates a new book object on every navigation, so depend on
  // its values to avoid reopening the same book.
  const { id, title, author, coverUrl, readable } = book;

  const notesKey = getNotesKey(id, localFile);
  const notes = useNotes(notesKey);
  const marker = useMarker();

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    let cancelled = false;
    let opened = false;
    let view: FoliateView | null = null;

    let currentCfi: string | undefined;
    const handleRelocate = (event: Event) => {
      const detail = (event as CustomEvent<RelocateDetail>).detail;
      const position = detail.fraction ?? 0;
      setFraction(position);
      setChapter(detail.tocItem ?? null);
      if (view?.renderer.setStyles) setEdges(chapterEdges(view.renderer));
      if (detail.cfi !== currentCfi) {
        currentCfi = detail.cfi;
        setPageCfi(detail.cfi);
        // The text has moved. Someone may be typing a note, so only move that.
        setMenu((open) => (open?.type === "edit" ? { ...open, position: null } : null));
      }
      if (opened && detail.cfi && !placeRef.current.changing) {
        saveProgress({
          book: { id, title, author, coverUrl, readable },
          location: detail.cfi,
          fraction: position,
        });
      }
    };

    const isScrolling = () => view?.renderer.getAttribute("flow") === "scrolled";

    const handleKeydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenPanel(null);
        setMenu(null);
        return;
      }
      // Let the slider and menus keep their native arrow-key behaviour.
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLSelectElement ||
        event.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const isFixed = view?.renderer && !view.renderer.setStyles;
      const isZoomed = isFixed && parseZoom(readStored(ZOOM_KEY)) > 1;
      if (isZoomed && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
        event.preventDefault();
        view?.renderer.scrollBy(0, event.key === "ArrowUp" ? -ARROW_SCROLL : ARROW_SCROLL);
      } else if (isScrolling() && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
        event.preventDefault();
        void (event.key === "ArrowUp" ? view?.prev(ARROW_SCROLL) : view?.next(ARROW_SCROLL));
      } else if (PREV_KEYS.has(event.key)) {
        event.preventDefault();
        void viewRef.current?.goLeft();
      } else if (NEXT_KEYS.has(event.key)) {
        event.preventDefault();
        void viewRef.current?.goRight();
      }
    };

    // Scrolling stops at the end of a chapter. Scrolling again from there
    // moves on, so nobody is carried into the next chapter by accident.
    let lastWheel = -Infinity;
    const handleWheel = (event: WheelEvent) => {
      // Not event.timeStamp, which counts from when each section was loaded.
      const now = performance.now();
      const isNewScroll = now - lastWheel > WHEEL_PAUSE;
      lastWheel = now;
      if (!view || !isNewScroll || event.ctrlKey || !isScrolling()) return;
      const { atStart, atEnd } = chapterEdges(view.renderer);
      if (event.deltaY > 0 && atEnd) void view.next();
      if (event.deltaY < 0 && atStart) void view.prev();
    };
    const closePopups = () => {
      setOpenPanel(null);
      setMenu(null);
    };

    // Shows the menu once a selection is finished, by mouse or by touch.
    const watchSelection = (doc: Document, index: number) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      let pointerDown = false;
      const showMenu = () => {
        const selection = doc.getSelection();
        if (cancelled || pointerDown || !view || !selection?.rangeCount || selection.isCollapsed) return;
        const range = selection.getRangeAt(0);
        const isFixed = !view.renderer.setStyles;
        // Every line of a PDF ends with a line break.
        const text = isFixed ? selection.toString().replace(/\s+/g, " ").trim() : selection.toString().trim();
        if (!text) return;
        setMenu({
          type: "selection",
          cfi: view.getCFI(index, range),
          text,
          // Several chapters can share a page, and foliate-js only knows the page.
          chapter: isFixed ? `Page ${index + 1}` : (view.getProgressOf(index, range).tocItem?.label?.trim() ?? ""),
          position: getMenuPosition(stage, range, SELECTION_MENU_HEIGHT),
        });
      };
      const schedule = () => {
        clearTimeout(timer);
        timer = setTimeout(showMenu, SELECTION_DELAY);
      };
      const release = () => {
        pointerDown = false;
        schedule();
      };
      doc.addEventListener("pointerdown", () => {
        pointerDown = true;
      });
      doc.addEventListener("pointerup", release);
      doc.addEventListener("pointercancel", release);
      doc.addEventListener("selectionchange", schedule);
    };

    const drawMarks = () => {
      for (const item of readNotes(notesKey)) {
        if (item.type !== "highlight") continue;
        view
          ?.addAnnotation({ value: item.cfi, mark: item })
          .catch((error: unknown) => console.error("Could not draw a highlight:", error));
      }
    };
    const handleDraw = (event: Event) => {
      const { draw, annotation, range } = (
        event as CustomEvent<{ draw: (shape: () => SVGElement) => void; annotation: DrawnMark; range: Range }>
      ).detail;
      draw(() => drawMark(range, annotation.mark));
    };
    const handleMarkTap = (event: Event) => {
      const { value, range } = (event as CustomEvent<{ value: string; range: Range }>).detail;
      // Selecting text inside a highlight also ends with a click on it.
      if (!range.startContainer.ownerDocument?.getSelection()?.isCollapsed) return;
      const item = readNotes(notesKey).find(({ type, cfi }) => type === "highlight" && cfi === value);
      if (item) setMenu({ type: "edit", itemId: item.id, position: getMenuPosition(stage, range, EDIT_MENU_HEIGHT) });
    };

    // Events inside a section's iframe do not reach the parent window,
    // so each newly loaded section document needs its own listener.
    const handleLoad = (event: Event) => {
      const { doc, index } = (event as CustomEvent<{ doc: Document; index: number }>).detail;
      doc.addEventListener("keydown", handleKeydown);
      doc.addEventListener("wheel", handleWheel, { passive: true });
      doc.addEventListener("pointerdown", closePopups);
      watchSelection(doc, index);
    };

    const start = async () => {
      try {
        const [file, { makeBook }, cfiModule] = await Promise.all([
          // foliate-js detects some formats from the file name.
          localFile ?? loadBookFile(id).then((blob) => new File([blob], `${id}.epub`)),
          import(/* webpackIgnore: true */ /* turbopackIgnore: true */ FOLIATE_VIEW_MODULE) as Promise<FoliateModule>,
          import(/* webpackIgnore: true */ /* turbopackIgnore: true */ FOLIATE_CFI_MODULE) as Promise<CfiModule>,
        ]);
        if (cancelled) return;

        setCfiTools(cfiModule);
        view = document.createElement("foliate-view") as FoliateView;
        view.addEventListener("relocate", handleRelocate);
        view.addEventListener("load", handleLoad);
        view.addEventListener("external-link", handleExternalLink);
        view.addEventListener("create-overlay", drawMarks);
        view.addEventListener("draw-annotation", handleDraw);
        view.addEventListener("show-annotation", handleMarkTap);
        stage.append(view);
        viewRef.current = view;

        const parsed = await makeBook(file);
        if (cancelled) return;
        const initialSettings = readReaderSettings();
        if (parsed.rendition?.layout === "pre-paginated" && initialSettings.columns === 1) {
          parsed.rendition.spread = "none";
        }
        await view.open(parsed);
        if (cancelled) return;
        applySettings(view, initialSettings);
        if (!view.renderer.setStyles) {
          view.renderer.setAttribute("zoom-factor", String(parseZoom(readStored(ZOOM_KEY))));
          // The menu cannot follow the text, so it moves to the bottom.
          view.renderer.addEventListener("scroll", () => {
            setMenu((open) => (open?.position ? { ...open, position: null } : open));
          });
        }
        appliedLayoutRef.current = getLayoutKey(initialSettings, readStored(TOOLBAR_KEY) === TOOLBAR_HIDDEN);
        placeRef.current = { changing: false };
        setFixedPages(!view.renderer.setStyles);
        setCanSearch(view.book.sections.some((section) => section.createDocument));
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
    stage.addEventListener("wheel", handleWheel, { passive: true });
    void start();

    return () => {
      cancelled = true;
      window.removeEventListener("keydown", handleKeydown);
      stage.removeEventListener("wheel", handleWheel);
      viewRef.current = null;
      view?.close();
      view?.remove();
    };
  }, [id, title, author, coverUrl, readable, localFile, notesKey, openCount]);

  useEffect(() => {
    const view = viewRef.current;
    const key = getLayoutKey(settings, toolbarHidden);
    if (status !== "ready" || !view?.renderer.setStyles || appliedLayoutRef.current === key) return;
    appliedLayoutRef.current = key;

    const place = placeRef.current;
    if (!place.changing) {
      const current = view.lastLocation?.cfi;
      // Keeps the older place if nobody has moved since it was restored.
      if (!place.cfi || current !== place.restoredAt) place.cfi = current;
      place.changing = true;
    }
    applySettings(view, settings);

    const timer = setTimeout(async () => {
      // A new font changes where the pages break.
      await view.renderer.getContents()[0]?.doc.fonts.ready;
      if (viewRef.current !== view || appliedLayoutRef.current !== key) return;
      place.changing = false;
      if (place.cfi) await view.renderer.goTo(view.resolveNavigation(place.cfi));
      place.restoredAt = view.lastLocation?.cfi;
    }, SETTLE_DELAY);
    return () => clearTimeout(timer);
  }, [status, settings, toolbarHidden]);

  useEffect(() => {
    if (status === "ready" && fixedPages) viewRef.current?.renderer.setAttribute("zoom-factor", String(zoom));
  }, [status, fixedPages, zoom]);

  const changeZoom = (step: -1 | 1) => {
    const next = zoomLevels[zoomLevels.indexOf(zoom) + step];
    if (next) writeStored(ZOOM_KEY, String(next));
  };

  const changeColumns = (columns: 1 | 2) => {
    updateReaderSettings({ columns });
    if (fixedPages) {
      setStatus("loading");
      setOpenCount((count) => count + 1);
    }
  };

  const sortedNotes = useMemo(() => {
    if (!cfiTools) return notes;
    return notes.toSorted((a, b) => {
      try {
        return cfiTools.compare(a.cfi, b.cfi);
      } catch {
        return 0; // A damaged place in a restored backup.
      }
    });
  }, [notes, cfiTools]);

  const pageBookmarks = useMemo(() => {
    if (!cfiTools || !pageCfi) return [];
    const start = cfiTools.collapse(pageCfi);
    const end = cfiTools.collapse(pageCfi, true);
    return notes.filter(({ type, cfi }) => {
      if (type !== "bookmark") return false;
      try {
        return cfi === start || (cfiTools.compare(cfi, start) >= 0 && cfiTools.compare(cfi, end) < 0);
      } catch {
        return false;
      }
    });
  }, [notes, cfiTools, pageCfi]);

  // Keeps the highlights on the page the same as the saved ones.
  const drawnRef = useRef<NoteItem[]>([]);
  useEffect(() => {
    const view = viewRef.current;
    const previous = drawnRef.current;
    drawnRef.current = notes;
    if (!view?.renderer) return;
    const report = (error: unknown) => console.error("Could not draw a highlight:", error);
    for (const item of previous) {
      const isGone = !notes.some(({ cfi, type }) => type === "highlight" && cfi === item.cfi);
      if (item.type === "highlight" && isGone) view.deleteAnnotation({ value: item.cfi }).catch(report);
    }
    for (const item of notes) {
      const old = previous.find((other) => other.id === item.id);
      if (item.type === "highlight" && old?.updatedAt !== item.updatedAt) {
        view.addAnnotation({ value: item.cfi, mark: item }).catch(report);
      }
    }
  }, [notes]);

  const save = (items: NoteItem[]) => {
    const saved = saveNotes(notesKey, book, items);
    setMessage(saved ? "" : "This could not be saved. The browser’s storage is full or blocked.");
    return saved;
  };

  const updateMark = (itemId: string, changes: Partial<Pick<Highlight, "style" | "color" | "note">>) => {
    save(
      readNotes(notesKey).map((item) =>
        item.id === itemId && item.type === "highlight" ? { ...item, ...changes, updatedAt: Date.now() } : item,
      ),
    );
  };

  const markSelection = (look: Pick<Highlight, "style" | "color">, addNote: boolean) => {
    if (menu?.type !== "selection") return;
    const { cfi, text, chapter: label } = menu;
    const items = readNotes(notesKey);
    const now = Date.now();
    // Marking the same words again changes the mark that is there.
    const existing = items.find((item) => item.type === "highlight" && item.cfi === cfi);
    const itemId = existing?.id ?? createItemId();
    const saved = existing
      ? save(items.map((item) => (item === existing ? { ...existing, ...look, updatedAt: now } : item)))
      : save([
          ...items,
          { type: "highlight", id: itemId, cfi, text, chapter: label, note: "", ...look, createdAt: now, updatedAt: now },
        ]);
    viewRef.current?.deselect();
    setMenu(saved && addNote ? { type: "edit", itemId, position: null } : null);
  };

  const deleteItem = (item: NoteItem) => {
    if (item.type === "highlight" && item.note && !window.confirm("Delete this highlight and its note?")) return;
    if (save(readNotes(notesKey).filter(({ id: otherId }) => otherId !== item.id))) setMenu(null);
  };

  const toggleBookmark = () => {
    if (!cfiTools || !pageCfi) return;
    const items = readNotes(notesKey);
    if (pageBookmarks.length > 0) {
      const removed = new Set(pageBookmarks.map((item) => item.id));
      save(items.filter((item) => !removed.has(item.id)));
      return;
    }
    const pageIndex = (viewRef.current?.resolveNavigation(pageCfi) as { index?: number } | undefined)?.index ?? 0;
    const pageText = viewRef.current?.lastLocation?.range?.toString().replace(/\s+/g, " ").trim() ?? "";
    const now = Date.now();
    save([
      ...items,
      {
        type: "bookmark",
        id: createItemId(),
        cfi: cfiTools.collapse(pageCfi),
        text: pageText.slice(0, BOOKMARK_TEXT_LENGTH) || `${Math.round(fraction * 100)}% of the book`,
        chapter: fixedPages ? `Page ${pageIndex + 1}` : (chapter?.label?.trim() ?? ""),
        createdAt: now,
        updatedAt: now,
      },
    ]);
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Copied.");
    } catch {
      setMessage("The browser did not allow copying.");
    }
    setMenu(null);
  };

  const openItem = async (item: NoteItem, edit: boolean) => {
    const isSmall = (stageRef.current?.clientWidth ?? 0) < SMALL_SCREEN;
    if (edit || isSmall) setOpenPanel(null);
    await viewRef.current?.goTo(item.cfi);
    setMenu(edit ? { type: "edit", itemId: item.id, position: null } : null);
  };

  const define = (text: string) => {
    setLookup({ word: text, language: viewRef.current?.language?.locale?.language ?? "en" });
    setOpenPanel("dictionary");
    setMenu(null);
  };

  const runSearch = async (query: string, isCurrent: () => boolean) => {
    const view = viewRef.current;
    if (!view) return;
    let total = 0;
    // Most books use curly apostrophes, but keyboards type straight ones.
    // The search in PDFs treats both the same.
    const texts = view.book.searchMatcher ? [query] : new Set([query.replace(/'/g, "’"), query]);
    for (const text of texts) {
      if (total > 0) return;
      for await (const step of view.search({ query: text, draw: drawSearchResult })) {
        if (!isCurrent()) return;
        if (step === "done") break;
        if ("progress" in step) {
          setSearch((current) => current && { ...current, progress: step.progress });
          continue;
        }
        total += step.subitems.length;
        const label = view.renderer.setStyles ? step.label : `Page ${step.index + 1}`;
        const group = { label, subitems: step.subitems };
        setSearch((current) => current && { ...current, total, groups: [...current.groups, group] });
        if (total >= MAX_SEARCH_RESULTS) {
          setSearch((current) => current && { ...current, isCut: true });
          return;
        }
      }
    }
  };

  const startSearch = (query: string) => {
    const count = ++searchCountRef.current;
    const isCurrent = () => searchCountRef.current === count;
    setSearch({ query, status: "searching", progress: 0, total: 0, groups: [], isCut: false, hasNoText: false });
    // Waits for the old search, because both draw on the same pages.
    runningSearchRef.current = runningSearchRef.current.then(async () => {
      if (!isCurrent()) return;
      let nextStatus: BookSearch["status"] = "done";
      try {
        await runSearch(query, isCurrent);
      } catch (error) {
        console.error("Search failed:", error);
        nextStatus = "error";
      }
      const hasNoText = viewRef.current?.book.hasText === false;
      if (isCurrent()) setSearch((current) => current && { ...current, status: nextStatus, hasNoText });
    });
  };

  const closeSearch = () => {
    searchCountRef.current++;
    setSearch(null);
    setOpenPanel(null);
    void runningSearchRef.current.then(() => viewRef.current?.clearSearch());
    searchButtonRef.current?.focus();
  };

  const openSearchResult = async (cfi: string) => {
    if ((stageRef.current?.clientWidth ?? 0) < SMALL_SCREEN) setOpenPanel(null);
    await viewRef.current?.goTo(cfi);
  };

  const setToolbarHidden = (hidden: boolean) => {
    writeStored(TOOLBAR_KEY, hidden ? TOOLBAR_HIDDEN : null);
    setOpenPanel(null);
    // The button that was used is gone, so keyboards continue from its opposite.
    if (!hidden) requestAnimationFrame(() => hideButtonRef.current?.focus());
  };

  const togglePanel = (panel: PanelName) => {
    setOpenPanel(openPanel === panel ? null : panel);
    setMenu(null);
  };

  // Clears "Copied." and storage messages by themselves.
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 4000);
    return () => clearTimeout(timer);
  }, [message]);

  const editedMark =
    menu?.type === "edit"
      ? notes.find((item): item is Highlight => item.type === "highlight" && item.id === menu.itemId)
      : undefined;
  const isBookmarked = pageBookmarks.length > 0;

  const isReady = status === "ready";
  const percent = Math.round(fraction * 100);
  const chapterHref = toc.some((item) => item.href === chapter?.href) ? chapter?.href : "";

  return (
    <div className={`reader ${toolbarHidden ? "reader--compact" : ""}`}>
      <header className="reader__header" hidden={toolbarHidden}>
        <Link href={isLocalId(id) ? "/saved" : bookHref(book)} className="search-back" aria-label={`Close ${title}`}>
          <span aria-hidden="true">←</span>
          Close
        </Link>
        <h1 className="reader__title" title={title}>
          {title}
        </h1>
        <button
          ref={hideButtonRef}
          type="button"
          className="reader__size reader__hide"
          aria-label="Hide toolbar"
          title="Hide toolbar"
          onClick={() => setToolbarHidden(true)}
        >
          <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="m3 10 5-5 5 5" />
          </svg>
        </button>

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
          <button
            type="button"
            className="reader__size"
            aria-label="Bookmark this page"
            aria-pressed={isBookmarked}
            disabled={!isReady}
            onClick={toggleBookmark}
          >
            <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill={isBookmarked ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5">
              <path d="M4 2h8v12l-4-3-4 3z" />
            </svg>
          </button>
          {canSearch && (
            <button
              ref={searchButtonRef}
              type="button"
              className="reader__size"
              aria-label="Search in this book"
              aria-expanded={openPanel === "search"}
              aria-controls={SEARCH_PANEL_ID}
              disabled={!isReady}
              onClick={() => togglePanel("search")}
            >
              <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5">
                <circle cx="7" cy="7" r="4.5" />
                <path d="M10.5 10.5 14 14" />
              </svg>
            </button>
          )}
          <button
            ref={notebookButtonRef}
            type="button"
            className="reader__size"
            aria-label="Notebook"
            aria-expanded={openPanel === "notebook"}
            aria-controls={NOTEBOOK_PANEL_ID}
            disabled={!isReady}
            onClick={() => togglePanel("notebook")}
          >
            Notes
          </button>
          <button
            ref={settingsButtonRef}
            type="button"
            className="reader__size"
            aria-label="Reading settings"
            aria-expanded={openPanel === "settings"}
            aria-controls={SETTINGS_PANEL_ID}
            onClick={() => togglePanel("settings")}
          >
            Aa
          </button>
        </div>
      </header>

      <div className="reader__stage" style={{ background: getColors(settings).background }}>
        <div ref={stageRef} className="reader__view" />
        {toolbarHidden && (
          <button
            type="button"
            autoFocus
            className="reader__size reader__show"
            aria-label="Show toolbar"
            title="Show toolbar"
            onClick={() => setToolbarHidden(false)}
          >
            <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="m3 6 5 5 5-5" />
            </svg>
          </button>
        )}
        {!isReady && (
          <div className="reader__overlay" role={status === "error" ? "alert" : "status"}>
            {status === "error" ? errorMessage : "Opening book..."}
          </div>
        )}
        {isReady && scrolling && edges.atStart && fraction > 0 && (
          <button
            type="button"
            className="reader__chapter-jump reader__chapter-jump--previous"
            onClick={() => void viewRef.current?.prev()}
          >
            ↑ Previous chapter
          </button>
        )}
        {isReady && scrolling && edges.atEnd && percent < 100 && (
          <button type="button" className="reader__chapter-jump" onClick={() => void viewRef.current?.next()}>
            Next chapter ↓
          </button>
        )}
        {isReady && fixedPages && (
          <div role="group" aria-label="Zoom" className="reader__zoom">
            <button
              type="button"
              className="reader__nav"
              aria-label="Zoom out"
              disabled={zoom === zoomLevels[0]}
              onClick={() => changeZoom(-1)}
            >
              −
            </button>
            <output>{Math.round(zoom * 100)}%</output>
            <button
              type="button"
              className="reader__nav"
              aria-label="Zoom in"
              disabled={zoom === zoomLevels.at(-1)}
              onClick={() => changeZoom(1)}
            >
              +
            </button>
          </div>
        )}
        {menu && (menu.type === "selection" || editedMark) && (
          <MarkMenu
            key={menu.type === "edit" ? menu.itemId : "selection"}
            mark={editedMark ?? null}
            position={menu.position}
            onMark={(look) => (editedMark ? updateMark(editedMark.id, look) : markSelection(look, false))}
            onAddNote={() => markSelection({ style: marker.style, color: marker.color }, true)}
            onNoteChange={(note) => editedMark && updateMark(editedMark.id, { note })}
            onCopy={() => void copyText(menu.type === "selection" ? menu.text : (editedMark?.text ?? ""))}
            onDefine={
              menu.type === "selection" && menu.text.length <= MAX_LOOKUP_LENGTH && menu.text.split(/\s+/).length <= 3
                ? () => define(menu.text)
                : undefined
            }
            onDelete={() => editedMark && deleteItem(editedMark)}
            onClose={() => setMenu(null)}
          />
        )}
        <p role="status" className="reader__message">
          {message}
        </p>
        {openPanel === "dictionary" && (
          <DictionaryPanel
            key={lookup.word}
            word={lookup.word}
            language={lookup.language}
            onClose={() => setOpenPanel(null)}
          />
        )}
        {openPanel === "search" && (
          <BookSearchPanel
            id={SEARCH_PANEL_ID}
            search={search}
            onSearch={startSearch}
            onOpen={(cfi) => void openSearchResult(cfi)}
            onClose={closeSearch}
          />
        )}
        {openPanel === "notebook" && (
          <NotebookPanel
            id={NOTEBOOK_PANEL_ID}
            book={book}
            items={sortedNotes}
            fixedPages={fixedPages}
            onOpen={(item) => void openItem(item, false)}
            onEdit={(item) => void openItem(item, true)}
            onDelete={deleteItem}
            onClose={() => {
              setOpenPanel(null);
              notebookButtonRef.current?.focus();
            }}
          />
        )}
        {openPanel === "settings" && (
          <ReaderSettingsPanel
            id={SETTINGS_PANEL_ID}
            settings={settings}
            fixedPages={fixedPages}
            onColumnsChange={changeColumns}
            onClose={() => {
              setOpenPanel(null);
              settingsButtonRef.current?.focus();
            }}
          />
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

import { useMemo } from "react";
import { readStored, useStoredEntries, useStoredValue, writeStored } from "./storage";
import type { Book } from "./types";

// Highlights, notes and bookmarks. Each book has its own localStorage entry.

const NOTES_PREFIX = "folio:notes:";
const MARKER_KEY = "folio:marker";
const BACKUP_VERSION = 1;
const MAX_TEXT = 5000;
const MAX_NOTE = 20_000;

export const markStyles = {
  highlight: "Highlight",
  underline: "Underline",
  squiggly: "Squiggly line",
  outline: "Circle",
} as const;

export type MarkStyle = keyof typeof markStyles;

export const markColors = [
  { name: "Yellow", value: "#f7d44c" },
  { name: "Green", value: "#6fd37a" },
  { name: "Blue", value: "#5fb0ff" },
  { name: "Pink", value: "#ff86c3" },
  { name: "Purple", value: "#ab8cff" },
] as const;

type ItemBase = {
  id: string;
  /** The place in the book, as an EPUB CFI. */
  cfi: string;
  /** The marked words, or the first words of a bookmarked page. */
  text: string;
  chapter: string;
  createdAt: number;
  updatedAt: number;
};

export type Highlight = ItemBase & { type: "highlight"; style: MarkStyle; color: string; note: string };
export type Bookmark = ItemBase & { type: "bookmark" };
export type NoteItem = Highlight | Bookmark;

type NotesBook = Pick<Book, "id" | "title" | "author">;
export type BookNotes = { key: string; book: NotesBook; items: NoteItem[] };

/**
 * Opened files are matched by name and size. Their ids are made up for each
 * browser, so notes could not follow them to another device.
 */
export function getNotesKey(bookId: string, file?: File): string {
  return file ? `file:${file.name}:${file.size}` : bookId;
}

function toText(value: unknown, limit: number): string {
  return typeof value === "string" ? value.slice(0, limit) : "";
}

const isColor = (value: unknown): value is string => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
const isStyle = (value: unknown): value is MarkStyle => typeof value === "string" && Object.hasOwn(markStyles, value);

// Backups are files that anyone could have edited, so every value is checked.
function parseItem(value: unknown): NoteItem | null {
  const item = value as Partial<Record<keyof Highlight, unknown>> | null;
  if (typeof item?.id !== "string" || typeof item.cfi !== "string" || !/^epubcfi\(.+\)$/.test(item.cfi)) return null;
  const createdAt = Number(item.createdAt) || 0;
  const base = {
    id: item.id.slice(0, 100),
    cfi: item.cfi,
    text: toText(item.text, MAX_TEXT),
    chapter: toText(item.chapter, 300),
    createdAt,
    updatedAt: Number(item.updatedAt) || createdAt,
  };
  if (item.type === "bookmark") return { ...base, type: "bookmark" };
  if (item.type !== "highlight") return null;
  return {
    ...base,
    type: "highlight",
    style: isStyle(item.style) ? item.style : "highlight",
    color: isColor(item.color) ? item.color : markColors[0].value,
    note: toText(item.note, MAX_NOTE),
  };
}

function parseNotes(key: string, value: unknown): BookNotes | null {
  const { book, items } = (value ?? {}) as { book?: Partial<Record<keyof NotesBook, unknown>>; items?: unknown };
  if (typeof book?.id !== "string" || !/^[\w-]+$/.test(book.id) || !Array.isArray(items)) return null;
  return {
    key,
    book: { id: book.id, title: toText(book.title, 500) || "Untitled", author: toText(book.author, 500) },
    items: items.map(parseItem).filter((item) => item !== null),
  };
}

function parseStored(key: string, raw: string | null): BookNotes | null {
  try {
    return parseNotes(key, JSON.parse(raw ?? "null"));
  } catch {
    return null;
  }
}

export function readNotes(key: string): NoteItem[] {
  return parseStored(key, readStored(NOTES_PREFIX + key))?.items ?? [];
}

export function useNotes(key: string): NoteItem[] {
  const raw = useStoredValue(NOTES_PREFIX + key);
  return useMemo(() => parseStored(key, raw ?? null)?.items ?? [], [key, raw]);
}

/** Notes for every book. Undefined until the browser has loaded them. */
export function useAllNotes(): BookNotes[] | undefined {
  const raw = useStoredEntries(NOTES_PREFIX);
  return useMemo(() => {
    if (raw === undefined) return undefined;
    return (JSON.parse(raw) as [string, string][])
      .map(([key, value]) => parseStored(key.slice(NOTES_PREFIX.length), value))
      .filter((notes) => notes !== null && notes.items.length > 0) as BookNotes[];
  }, [raw]);
}

/** Returns false if the browser could not save. */
export function saveNotes(key: string, book: NotesBook, items: NoteItem[]): boolean {
  if (items.length === 0) return writeStored(NOTES_PREFIX + key, null);
  const { id, title, author } = book;
  return writeStored(NOTES_PREFIX + key, JSON.stringify({ book: { id, title, author }, items }));
}

export function deleteNotes(key: string) {
  writeStored(NOTES_PREFIX + key, null);
}

export function createItemId(): string {
  // crypto.randomUUID only exists on https, and home servers often use http.
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** The last style and color used, and the reader's own color. */
export type Marker = { style: MarkStyle; color: string; custom: string };

const defaultMarker: Marker = { style: "highlight", color: markColors[0].value, custom: "#ff9f43" };

function parseMarker(raw: string | null | undefined): Marker {
  try {
    const stored = (JSON.parse(raw ?? "null") ?? {}) as Partial<Record<keyof Marker, unknown>>;
    return {
      style: isStyle(stored.style) ? stored.style : defaultMarker.style,
      color: isColor(stored.color) ? stored.color : defaultMarker.color,
      custom: isColor(stored.custom) ? stored.custom : defaultMarker.custom,
    };
  } catch {
    return defaultMarker;
  }
}

export function useMarker(): Marker {
  const raw = useStoredValue(MARKER_KEY);
  return useMemo(() => parseMarker(raw), [raw]);
}

export function updateMarker(changes: Partial<Marker>) {
  writeStored(MARKER_KEY, JSON.stringify({ ...parseMarker(readStored(MARKER_KEY)), ...changes }));
}

function download(name: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Some browsers start the download after click() returns.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Saves one book's notes as a Markdown document, in the order given. */
export function exportNotes(book: NotesBook, items: NoteItem[]) {
  const lines = [`# ${book.title}`, ...(book.author ? ["", book.author] : [])];
  let chapter: string | null = null;
  for (const item of items) {
    if (item.chapter !== chapter) {
      chapter = item.chapter;
      lines.push("", `## ${chapter || "Other"}`);
    }
    const quote = item.text.replace(/\s+/g, " ").trim();
    lines.push("", item.type === "bookmark" ? `- Bookmark: ${quote}…` : `> ${quote}`);
    if (item.type === "highlight" && item.note) lines.push("", item.note);
  }
  const name = book.title.replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 80) || "book";
  download(`${name} - notes.md`, "text/markdown", `${lines.join("\n")}\n`);
}

export function downloadBackup(notes: BookNotes[]) {
  const date = new Date().toISOString().slice(0, 10);
  download(`folio-notes-${date}.json`, "application/json", JSON.stringify({ folio: BACKUP_VERSION, notes }));
}

/** Adds a backup to the notes already here. The newer copy of an item wins. */
export async function restoreBackup(file: File): Promise<number> {
  const invalid = new Error("This is not a Folio notes backup.");
  let data: { folio?: unknown; notes?: unknown } | null;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw invalid;
  }
  if (data?.folio !== BACKUP_VERSION || !Array.isArray(data.notes)) throw invalid;

  let count = 0;
  for (const value of data.notes as ({ key?: unknown } | null)[]) {
    const notes = typeof value?.key === "string" ? parseNotes(value.key.slice(0, 500), value) : null;
    if (!notes) continue;
    const merged = new Map(readNotes(notes.key).map((item) => [item.id, item]));
    for (const item of notes.items) {
      const existing = merged.get(item.id);
      if (!existing || existing.updatedAt < item.updatedAt) merged.set(item.id, item);
    }
    if (!saveNotes(notes.key, notes.book, [...merged.values()])) {
      throw new Error("The backup could not be saved. This browser’s storage is full or blocked.");
    }
    count += notes.items.length;
  }
  return count;
}

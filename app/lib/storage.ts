import { useMemo, useSyncExternalStore } from "react";
import type { Book } from "./types";

// Everything personal stays in this browser. There are no accounts.

const CHANGE_EVENT = "folio:storage";
const MY_LIST_KEY = "folio:my-list";
const PROGRESS_KEY = "folio:progress";

export type Progress = {
  book: Book;
  /** The exact place in the book, as an EPUB CFI. */
  location: string;
  /** How much of the book has been read, from 0 to 1. */
  fraction: number;
  updatedAt: number;
};

export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // Storage can be blocked by browser settings.
  }
}

/** Null removes the key. Returns false if storage is full or blocked. */
export function writeStored(key: string, value: string | null): boolean {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return true;
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

/** Undefined on the server and during hydration, null when nothing is stored. */
export function useStoredValue(key: string): string | null | undefined {
  return useSyncExternalStore<string | null | undefined>(
    subscribe,
    () => readStored(key),
    () => undefined,
  );
}

function readEntries(prefix: string): string {
  try {
    const keys = Object.keys(localStorage).filter((key) => key.startsWith(prefix));
    return JSON.stringify(keys.sort().map((key) => [key, localStorage.getItem(key)]));
  } catch {
    return "[]";
  }
}

/** Every stored [key, value] whose key starts with prefix, as JSON. Undefined during hydration. */
export function useStoredEntries(prefix: string): string | undefined {
  return useSyncExternalStore<string | undefined>(
    subscribe,
    () => readEntries(prefix),
    () => undefined,
  );
}

function isBook(value: unknown): value is Book {
  const book = value as Book | null;
  return typeof book?.id === "string" && typeof book.title === "string";
}

function parseList<T>(raw: string | null, isValid: (item: T) => boolean): T[] {
  try {
    const list: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(list) ? list.filter(isValid) : [];
  } catch {
    return [];
  }
}

const parseMyList = (raw: string | null) => parseList<Book>(raw, isBook);

const parseProgress = (raw: string | null) =>
  parseList<Progress>(
    raw,
    (item) => isBook(item?.book) && typeof item.location === "string" && typeof item.fraction === "number",
  );

/** Saved books, newest first. Undefined until the browser has loaded them. */
export function useMyList(): Book[] | undefined {
  const raw = useStoredValue(MY_LIST_KEY);
  return useMemo(() => (raw === undefined ? undefined : parseMyList(raw)), [raw]);
}

export function toggleSaved(book: Book) {
  const list = parseMyList(readStored(MY_LIST_KEY));
  const others = list.filter((saved) => saved.id !== book.id);
  writeStored(MY_LIST_KEY, JSON.stringify(others.length < list.length ? others : [book, ...list]));
}

/** Books that have been opened, most recent first. */
export function useProgress(): Progress[] | undefined {
  const raw = useStoredValue(PROGRESS_KEY);
  return useMemo(() => (raw === undefined ? undefined : parseProgress(raw)), [raw]);
}

export function readProgress(id: string): Progress | undefined {
  return parseProgress(readStored(PROGRESS_KEY)).find((item) => item.book.id === id);
}

export function saveProgress(progress: Omit<Progress, "updatedAt">) {
  const others = parseProgress(readStored(PROGRESS_KEY)).filter(
    (item) => item.book.id !== progress.book.id,
  );
  writeStored(PROGRESS_KEY, JSON.stringify([{ ...progress, updatedAt: Date.now() }, ...others]));
}

export function removeProgress(id: string) {
  const others = parseProgress(readStored(PROGRESS_KEY)).filter((item) => item.book.id !== id);
  writeStored(PROGRESS_KEY, JSON.stringify(others));
}

export function clearProgress() {
  writeStored(PROGRESS_KEY, "[]");
}

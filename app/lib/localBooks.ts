import { useEffect, useState } from "react";
import type { Book } from "./types";

// Files opened from this device. They are kept in IndexedDB, in this browser,
// and are never uploaded.

const DATABASE = "folio";
const STORE = "files";
const CHANGE_EVENT = "folio:files";

export type LocalBook = { id: string; book: Book; file: File; addedAt: number };

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      // Wait for the transaction, because a full disk only fails at the end.
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export async function getLocalBooks(): Promise<LocalBook[]> {
  const books = await run<LocalBook[]>("readonly", (store) => store.getAll());
  return books.sort((a, b) => b.addedAt - a.addedAt);
}

export function getLocalBook(id: string): Promise<LocalBook | undefined> {
  return run<LocalBook | undefined>("readonly", (store) => store.get(id));
}

export async function addLocalBook(localBook: LocalBook) {
  await run("readwrite", (store) => store.put(localBook));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export async function removeLocalBook(id: string) {
  await run("readwrite", (store) => store.delete(id));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Undefined while loading. */
export function useLocalBooks(): LocalBook[] | undefined {
  const [books, setBooks] = useState<LocalBook[]>();

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      getLocalBooks()
        // Private windows can block IndexedDB.
        .catch(() => [])
        .then((loaded) => {
          if (!cancelled) setBooks(loaded);
        });
    };
    load();
    window.addEventListener(CHANGE_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(CHANGE_EVENT, load);
    };
  }, []);

  return books;
}

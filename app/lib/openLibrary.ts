import { cacheLife } from "next/cache";
import type { Book } from "./types";

// Open Library supplies synopses, and details of modern books that can be
// listed but not read here. API docs: https://openlibrary.org/developers/api

const BASE_URL = "https://openlibrary.org";

type SearchDoc = {
  key: string;
  title: string;
  author_name?: string[];
  cover_i?: number;
  first_publish_year?: number;
  /** "public" and "borrowable" books can be read on Open Library. */
  ebook_access?: string;
};

export type WorkDetails = {
  book: Book;
  access: "public" | "borrowable" | null;
  year: number | null;
  description: string | null;
  subjects: string[];
};

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Open Library returned ${response.status}`);
  return response.json() as Promise<T>;
}

async function searchDocs(params: Record<string, string>): Promise<SearchDoc[]> {
  const query = new URLSearchParams({
    ...params,
    fields: "key,title,author_name,cover_i,first_publish_year,ebook_access",
  });
  return (await getJson<{ docs: SearchDoc[] }>(`/search.json?${query}`)).docs;
}

function getAccess({ ebook_access: access }: SearchDoc): WorkDetails["access"] {
  return access === "public" || access === "borrowable" ? access : null;
}

function toBook(doc: SearchDoc): Book {
  return {
    id: doc.key.replace("/works/", ""),
    title: doc.title,
    author: doc.author_name?.[0] ?? "",
    coverUrl: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg` : null,
    readable: false,
    borrowable: getAccess(doc) !== null,
  };
}

/** Descriptions are Markdown-like, and often end with source notes and links. */
function cleanDescription(value: unknown): string | null {
  const text = typeof value === "string" ? value : (value as { value?: unknown } | undefined)?.value;
  if (typeof text !== "string") return null;
  return (
    text
      .replace(/\r/g, "")
      .split(/\n\s*(?:-{3,}|\*{3,}|_{3,})|\n\s*(?:Also )?contained in:/i)[0]
      .replace(/\(?\[source\]\[?\d*\]?\)?/gi, "")
      .replace(/^\s*\[\d+\]:.*$/gm, "")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/\[([^\]]+)\]\[\d+\]/g, "$1")
      .replace(/[*_]{1,2}(\S(?:.*?\S)?)[*_]{1,2}/g, "$1")
      .trim() || null
  );
}

// Failed requests throw, so they are never cached. Callers decide what to show.

export async function searchOpenLibrary(query: string, limit: number): Promise<Book[]> {
  "use cache";
  cacheLife("days");
  return (await searchDocs({ q: query, limit: String(limit) })).map(toBook);
}

/** The synopsis and first publication year for a Project Gutenberg book. */
export async function findSynopsis(title: string, author: string) {
  "use cache";
  cacheLife("weeks");
  const mainTitle = title.split(/[;:]/)[0].trim();
  const [doc] = await searchDocs({ title: mainTitle, ...(author && { author }), limit: "1" });
  if (!doc) return { year: null, description: null };
  const work = await getJson<{ description?: unknown }>(`${doc.key}.json`);
  return { year: doc.first_publish_year ?? null, description: cleanDescription(work.description) };
}

export function isWorkId(id: string): boolean {
  return /^OL\d+W$/.test(id);
}

/** Returns null if Open Library has no such work. */
export async function getWork(id: string): Promise<WorkDetails | null> {
  "use cache";
  cacheLife("weeks");
  const [doc] = await searchDocs({ q: `key:/works/${id}`, limit: "1" });
  if (!doc) return null;
  const work = await getJson<{ description?: unknown; subjects?: string[] }>(`/works/${id}.json`);
  return {
    book: toBook(doc),
    access: getAccess(doc),
    year: doc.first_publish_year ?? null,
    description: cleanDescription(work.description),
    subjects: (work.subjects ?? []).slice(0, 5),
  };
}

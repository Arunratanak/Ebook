import { readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import type { Genre } from "./genres";
import type { Book } from "./types";

// Server only. The catalog is a local copy of Project Gutenberg's own feed,
// rebuilt by scripts/update-catalog.mjs, so browsing and searching never
// depend on another service being up.

export type CatalogBook = {
  id: number;
  title: string;
  author: string;
  genres: Genre[];
  fiction: boolean;
  subjects: string[];
  /** Downloads in 30 days, or 0 for books outside Gutenberg's top 100. */
  downloads: number;
};

export type BookKind = "fiction" | "non-fiction";
export type SortOrder = "popular" | "newest" | "title";

type IndexedBook = { book: CatalogBook; title: string; author: string; text: string };
type Catalog = { books: CatalogBook[]; byId: Map<number, CatalogBook>; index: IndexedBook[] };

let catalog: Catalog | undefined;

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function getCatalog(): Catalog {
  if (!catalog) {
    const file = readFileSync(path.join(process.cwd(), "data", "catalog.json.gz"));
    // Already sorted by popularity.
    const books = JSON.parse(gunzipSync(file).toString("utf8")) as CatalogBook[];
    catalog = {
      books,
      byId: new Map(books.map((book) => [book.id, book])),
      index: books.map((book) => {
        const title = normalize(book.title);
        const author = normalize(book.author);
        const genres = book.genres.join(" ").replace(/-/g, " ");
        return { book, title, author, text: ` ${title} ${author} ${genres} ${normalize(book.subjects.join(" "))}` };
      }),
    };
  }
  return catalog;
}

export function toBook({ id, title, author }: CatalogBook): Book {
  return {
    id: String(id),
    title,
    author,
    coverUrl: `https://www.gutenberg.org/cache/epub/${id}/pg${id}.cover.medium.jpg`,
    readable: true,
  };
}

export function getCatalogBook(id: string): CatalogBook | undefined {
  return /^[1-9]\d*$/.test(id) ? getCatalog().byId.get(Number(id)) : undefined;
}

export function getTopBooks(limit: number): Book[] {
  return getCatalog().books.slice(0, limit).map(toBook);
}

type Filters = { kind?: BookKind; genre?: Genre; sort?: SortOrder };

export function browseBooks({ kind, genre, sort = "popular" }: Filters, offset: number, limit: number) {
  const matches = getCatalog().books.filter(
    (book) =>
      (!kind || book.fiction === (kind === "fiction")) && (!genre || book.genres.includes(genre)),
  );
  // Gutenberg numbers its books in the order they are released.
  if (sort === "newest") matches.sort((a, b) => b.id - a.id);
  if (sort === "title") matches.sort((a, b) => a.title.localeCompare(b.title, "en"));
  return { total: matches.length, books: matches.slice(offset, offset + limit).map(toBook) };
}

export function getBooksByAuthor(author: string, excludeId: number, limit: number): Book[] {
  if (!author || /^(various|anonymous|unknown)$/i.test(author)) return [];
  return getCatalog()
    .books.filter((book) => book.author === author && book.id !== excludeId)
    .slice(0, limit)
    .map(toBook);
}

/** Every word must start a word in the title, author, genres or subjects. */
export function searchBooks(query: string, offset: number, limit: number) {
  const phrase = normalize(query);
  if (!phrase) return { total: 0, books: [] };
  const words = phrase.split(" ").map((word) => ` ${word}`);

  const rank = ({ title, author }: IndexedBook): number => {
    if (title === phrase) return 0;
    if (author === phrase) return 1;
    if (title.startsWith(phrase)) return 2;
    if (words.every((word) => ` ${title} ${author}`.includes(word))) return 3;
    return 4;
  };
  const matches = getCatalog()
    .index.filter(({ text }) => words.every((word) => text.includes(word)))
    .map((entry) => ({ entry, rank: rank(entry) }))
    // The sort is stable, so popularity decides between equal ranks.
    .sort((a, b) => a.rank - b.rank);

  return {
    total: matches.length,
    books: matches.slice(offset, offset + limit).map(({ entry }) => toBook(entry.book)),
  };
}

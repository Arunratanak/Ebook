import type { Genre } from "./genres";
import type { Book } from "./types";

// The catalog is a local copy of Project Gutenberg's own feed, rebuilt by
// scripts/update-catalog.mjs. The build reads it in serverCatalog.ts, and the
// browser downloads it in clientCatalog.ts.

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
type Filters = { kind?: BookKind; genre?: Genre; sort?: SortOrder };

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

function buildIndex(books: CatalogBook[]): IndexedBook[] {
  return books.map((book) => {
    const title = normalize(book.title);
    const author = normalize(book.author);
    const genres = book.genres.join(" ").replace(/-/g, " ");
    return { book, title, author, text: ` ${title} ${author} ${genres} ${normalize(book.subjects.join(" "))}` };
  });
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

/** Expects books sorted by popularity, as the catalog file is. */
export class Catalog {
  private readonly books: CatalogBook[];
  private readonly byId: Map<number, CatalogBook>;
  private index: IndexedBook[] | undefined;

  constructor(books: CatalogBook[]) {
    this.books = books;
    this.byId = new Map(books.map((book) => [book.id, book]));
  }

  find(id: string): CatalogBook | undefined {
    return /^[1-9]\d*$/.test(id) ? this.byId.get(Number(id)) : undefined;
  }

  top(limit: number): Book[] {
    return this.books.slice(0, limit).map(toBook);
  }

  browse({ kind, genre, sort = "popular" }: Filters, offset: number, limit: number) {
    const matches = this.books.filter(
      (book) =>
        (!kind || book.fiction === (kind === "fiction")) && (!genre || book.genres.includes(genre)),
    );
    // Gutenberg numbers its books in the order they are released.
    if (sort === "newest") matches.sort((a, b) => b.id - a.id);
    if (sort === "title") {
      const { compare } = new Intl.Collator("en");
      matches.sort((a, b) => compare(a.title, b.title));
    }
    return { total: matches.length, books: matches.slice(offset, offset + limit).map(toBook) };
  }

  byAuthor(author: string, excludeId: number, limit: number): Book[] {
    if (!author || /^(various|anonymous|unknown)$/i.test(author)) return [];
    return this.books
      .filter((book) => book.author === author && book.id !== excludeId)
      .slice(0, limit)
      .map(toBook);
  }

  /** Every word must start a word in the title, author, genres or subjects. */
  search(query: string, offset: number, limit: number) {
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
    // Built on the first search, because only the search page needs it.
    this.index ??= buildIndex(this.books);
    const matches = this.index
      .filter(({ text }) => words.every((word) => text.includes(word)))
      .map((entry) => ({ entry, rank: rank(entry) }))
      // The sort is stable, so popularity decides between equal ranks.
      .sort((a, b) => a.rank - b.rank);

    return {
      total: matches.length,
      books: matches.slice(offset, offset + limit).map(({ entry }) => toBook(entry.book)),
    };
  }
}

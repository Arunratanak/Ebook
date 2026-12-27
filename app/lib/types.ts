export type Book = {
  /**
   * A Project Gutenberg number ("84"), an Open Library work id ("OL123W"), or
   * "local-..." for a file opened from this device.
   */
  id: string;
  title: string;
  author: string;
  coverUrl: string | null;
  /** True for books that can be opened in the reader. */
  readable: boolean;
  /** True if Open Library lends this book or lets anyone read it. */
  borrowable?: boolean;
};

export function isLocalId(id: string): boolean {
  return /^local-[a-z0-9-]+$/.test(id);
}

export function readHref(id: string): string {
  return `/read?id=${id}`;
}

/** Files from this device have no details page, so they open in the reader. */
export function bookHref(book: Book): string {
  return isLocalId(book.id) ? readHref(book.id) : `/book?id=${book.id}`;
}

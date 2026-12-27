export type Book = {
  /** A Project Gutenberg number ("84") or an Open Library work id ("OL123W"). */
  id: string;
  title: string;
  author: string;
  coverUrl: string | null;
  /** True for Project Gutenberg books, which can be opened in the reader. */
  readable: boolean;
};

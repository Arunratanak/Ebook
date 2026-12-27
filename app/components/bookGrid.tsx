import Link from "next/link";
import type { Book } from "../lib/types";
import BookCover from "./bookCover";

export default function BookGrid({ books }: { books: Book[] }) {
  return (
    <ul className="book-grid">
      {books.map((book) => (
        <li key={book.id}>
          <Link href={`/book/${book.id}`} className="book-card">
            <BookCover book={book} />
            <span className="book-card__title" title={book.title}>
              {book.title}
            </span>
            <span className="book-card__author">{book.author || "Unknown author"}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

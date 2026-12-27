import Link from "next/link";
import { bookHref, type Book } from "../lib/types";
import BookCover from "./bookCover";

export default function BookGrid({ books }: { books: Book[] }) {
  return (
    <ul className="book-grid">
      {books.map((book) => (
        <li key={book.id}>
          <Link href={bookHref(book)} className="book-card">
            <BookCover book={book} />
            {book.borrowable && <span className="book-card__badge">Borrow</span>}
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

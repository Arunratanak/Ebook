"use client";

import Link from "next/link";
import { useRef } from "react";
import { bookHref as defaultHref, type Book } from "../lib/types";
import BookCover from "./bookCover";

type BookRowProps = {
  title: string;
  books: Book[];
  /** Where "View all" goes. */
  href?: string;
  /** Shows large position numbers, for top 10 lists. */
  ranked?: boolean;
  /** Where each book links to. Defaults to its details page. */
  bookHref?: (book: Book) => string;
  /** How much of each book has been read, from 0 to 1, by book id. */
  progress?: Record<string, number>;
};

export default function BookRow({ title, books, href, ranked, bookHref, progress }: BookRowProps) {
  const track = useRef<HTMLUListElement>(null);

  const scroll = (direction: 1 | -1) => {
    track.current?.scrollBy({ left: direction * track.current.clientWidth * 0.85, behavior: "smooth" });
  };

  return (
    <section className="book-row" aria-label={title}>
      <header className="book-row__header">
        <h2 className="book-shelf__title">{title}</h2>
        {href && (
          <Link href={href} className="book-shelf__toggle" aria-label={`View all: ${title}`}>
            View all <span aria-hidden="true">→</span>
          </Link>
        )}
      </header>

      <div className="book-row__viewport">
        <button
          type="button"
          className="book-row__arrow book-row__arrow--previous"
          aria-label={`Scroll ${title} back`}
          onClick={() => scroll(-1)}
        >
          ‹
        </button>
        <ul ref={track} className={`book-row__track ${ranked ? "book-row__track--ranked" : ""}`}>
          {books.map((book, index) => (
            <li key={book.id} className="book-row__item">
              {ranked && (
                <span className="book-row__rank" aria-hidden="true">
                  {index + 1}
                </span>
              )}
              <Link href={(bookHref ?? defaultHref)(book)} className="row-book">
                <BookCover book={book} />
                {progress && (
                  <span
                    className="row-book__progress"
                    role="img"
                    aria-label={`${Math.round((progress[book.id] ?? 0) * 100)}% read`}
                  >
                    <span style={{ width: `${(progress[book.id] ?? 0) * 100}%` }} />
                  </span>
                )}
                <span className="book-card__title" title={book.title}>
                  {book.title}
                </span>
                <span className="book-card__author">{book.author || "Unknown author"}</span>
              </Link>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="book-row__arrow book-row__arrow--next"
          aria-label={`Scroll ${title} forward`}
          onClick={() => scroll(1)}
        >
          ›
        </button>
      </div>
    </section>
  );
}

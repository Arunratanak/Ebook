"use client";

import Link from "next/link";
import { removeLocalBook, useLocalBooks } from "../lib/localBooks";
import { removeProgress } from "../lib/storage";
import { readHref, type Book } from "../lib/types";
import OpenFileButton from "./openFileButton";

export default function MyFiles() {
  const files = useLocalBooks();

  const remove = async (book: Book) => {
    if (!window.confirm(`Remove “${book.title}” from this browser? Your original file is not affected.`)) return;
    await removeLocalBook(book.id);
    removeProgress(book.id);
  };

  return (
    <section className="my-files" aria-labelledby="my-files">
      <h2 id="my-files">My files</h2>
      <p className="result-count">
        Read your own EPUB, PDF, MOBI, AZW3, FB2 or CBZ files. They stay in this browser and are never uploaded.
      </p>
      <OpenFileButton />
      {!!files?.length && (
        <ul className="reading-list">
          {files.map(({ book, file }) => (
            <li key={book.id}>
              <Link href={readHref(book.id)}>{book.title}</Link>
              <span className="book-details__note">{book.author || file.name}</span>
              <button type="button" className="secondary-button my-files__remove" onClick={() => void remove(book)}>
                Remove<span className="visually-hidden"> {book.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

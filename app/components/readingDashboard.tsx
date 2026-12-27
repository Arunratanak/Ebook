"use client";

import Link from "next/link";
import { clearProgress, useProgress } from "../lib/storage";
import { bookHref, readHref } from "../lib/types";
import NotesDashboard from "./notesDashboard";

export default function ReadingDashboard() {
  const progress = useProgress();

  const clear = () => {
    if (window.confirm("Forget your place in every book?")) clearProgress();
  };

  return (
    <main className="search-dashboard">
      <header className="page-header">
        <h1 className="page-header__title">Your reading</h1>
        <p className="page-header__count">Kept in this browser only</p>
      </header>

      {progress && progress.length > 0 && (
        <>
          <ul className="reading-list">
            {progress.map(({ book, fraction, updatedAt }) => {
              const percent = Math.round(fraction * 100);
              return (
                <li key={book.id}>
                  <Link href={bookHref(book)}>{book.title}</Link>
                  <span className="book-details__note">
                    {percent}% read · last opened {new Date(updatedAt).toLocaleDateString()}
                  </span>
                  <Link href={readHref(book.id)} className="secondary-button">
                    Continue<span className="visually-hidden"> reading {book.title}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <button type="button" className="secondary-button" onClick={clear}>
            Clear reading history
          </button>
        </>
      )}
      {progress?.length === 0 && (
        <div className="search-empty">
          <p>You haven’t started a book yet.</p>
          <p>
            Find one in the <Link href="/library">library</Link>.
          </p>
        </div>
      )}
      <NotesDashboard />
    </main>
  );
}

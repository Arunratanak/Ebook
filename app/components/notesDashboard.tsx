"use client";

import Link from "next/link";
import { useRef, useState, type ChangeEvent } from "react";
import { deleteNotes, downloadBackup, restoreBackup, useAllNotes, type BookNotes } from "../lib/notes";
import { readHref } from "../lib/types";

function describe({ items }: BookNotes): string {
  const bookmarks = items.filter((item) => item.type === "bookmark").length;
  const highlights = items.length - bookmarks;
  return [
    highlights > 0 && `${highlights} ${highlights === 1 ? "highlight" : "highlights"}`,
    bookmarks > 0 && `${bookmarks} ${bookmarks === 1 ? "bookmark" : "bookmarks"}`,
  ]
    .filter(Boolean)
    .join(", ");
}

/** Lists the books with notes, and moves notes between devices. */
export default function NotesDashboard() {
  const notes = useAllNotes();
  const inputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");

  const remove = ({ key, book }: BookNotes) => {
    if (window.confirm(`Delete all highlights, notes and bookmarks in “${book.title}”?`)) deleteNotes(key);
  };

  const restore = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const count = await restoreBackup(file);
      setMessage(`Restored ${count} ${count === 1 ? "item" : "items"}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The backup could not be restored.");
    }
    input.value = ""; // Lets the same file be chosen again.
  };

  return (
    <section className="my-files" aria-labelledby="my-notes">
      <h2 id="my-notes">Notes and highlights</h2>
      <p className="result-count">
        Kept in this browser only. Save a backup to keep them safe or move them to another device.
      </p>
      <div className="notes-actions">
        <button
          type="button"
          className="secondary-button"
          disabled={!notes?.length}
          onClick={() => notes && downloadBackup(notes)}
        >
          Save a backup
        </button>
        <button type="button" className="secondary-button" onClick={() => inputRef.current?.click()}>
          Restore a backup
        </button>
        <input ref={inputRef} type="file" accept=".json,application/json" hidden onChange={(event) => void restore(event)} />
      </div>
      <p role="status" className="open-file__message">
        {message}
      </p>
      {!!notes?.length && (
        <ul className="reading-list">
          {notes.map((entry) => (
            <li key={entry.key}>
              <Link href={readHref(entry.book.id)}>{entry.book.title}</Link>
              <span className="book-details__note">{describe(entry)}</span>
              <button type="button" className="secondary-button" onClick={() => remove(entry)}>
                Delete<span className="visually-hidden"> notes in {entry.book.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

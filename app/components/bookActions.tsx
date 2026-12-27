"use client";

import Link from "next/link";
import { toggleSaved, useMyList, useProgress } from "../lib/storage";
import { readHref, type Book } from "../lib/types";

export function ReadLink({ book }: { book: Book }) {
  const started = useProgress()?.some((item) => item.book.id === book.id);
  return (
    <Link href={readHref(book.id)} className="primary-button">
      <span aria-hidden="true">▶</span>
      {started ? "Continue reading" : "Start reading"}
    </Link>
  );
}

export function SaveButton({ book }: { book: Book }) {
  const saved = useMyList()?.some((item) => item.id === book.id) ?? false;
  return (
    <button type="button" className="secondary-button" aria-pressed={saved} onClick={() => toggleSaved(book)}>
      {saved ? "✓ In My List" : "+ My List"}
    </button>
  );
}

"use client";

import Link from "next/link";
import { useMyList } from "../lib/storage";
import BookGrid from "./bookGrid";
import MyFiles from "./myFiles";

export default function MyListDashboard() {
  const books = useMyList();

  return (
    <main className="search-dashboard">
      <header className="page-header">
        <h1 className="page-header__title">My List</h1>
        <p className="page-header__count">
          {books ? `${books.length} saved ${books.length === 1 ? "book" : "books"}` : "Loading..."}
        </p>
      </header>
      {books && books.length > 0 && <BookGrid books={books} />}
      {books?.length === 0 && (
        <div className="search-empty">
          <p>Your list is empty.</p>
          <p>
            Open a book from the <Link href="/library">library</Link> and choose “+ My List”.
          </p>
        </div>
      )}
      <MyFiles />
    </main>
  );
}

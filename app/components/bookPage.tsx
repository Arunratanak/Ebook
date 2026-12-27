"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toBook, type Catalog, type CatalogBook } from "../lib/catalog";
import { useCatalog } from "../lib/clientCatalog";
import { genres } from "../lib/genres";
import { findSynopsis, getWork, isWorkId } from "../lib/openLibrary";
import type { Book } from "../lib/types";
import { useAsync } from "../lib/useAsync";
import { usePageTitle } from "../lib/usePageTitle";
import { ReadLink, SaveButton } from "./bookActions";
import BookCover from "./bookCover";
import BookRow from "./bookRow";
import CatalogMessage from "./catalogMessage";

function authorSearch(author: string) {
  return `/search?${new URLSearchParams({ q: author })}`;
}

type DetailsProps = { book: Book; actions: React.ReactNode; tags: React.ReactNode; children: React.ReactNode };

function Details({ book, actions, tags, children }: DetailsProps) {
  return (
    <div className="book-details">
      <div className="book-details__cover">
        <BookCover key={book.id} book={book} eager />
      </div>
      <div className="book-details__info">
        <h1 className="book-details__title">{book.title}</h1>
        {book.author && (
          <p className="book-details__author">
            by <Link href={authorSearch(book.author)}>{book.author}</Link>
          </p>
        )}
        <div className="book-details__tags">{tags}</div>
        <div className="hero__cta">{actions}</div>
        <section aria-labelledby="synopsis">
          <h2 id="synopsis">Synopsis</h2>
          {children}
        </section>
      </div>
    </div>
  );
}

function BookNotFound() {
  return (
    <div className="search-empty">
      <p>This book could not be found.</p>
      <p>
        Try the <Link href="/search">search</Link>.
      </p>
    </div>
  );
}

function Synopsis({ book }: { book: CatalogBook }) {
  const { status, data } = useAsync(() => findSynopsis(book.title, book.author));
  if (status === "loading") return <p className="book-details__note">Loading synopsis...</p>;
  return (
    <>
      <p className="book-details__synopsis">
        {data?.description ??
          (data ? "No synopsis is available for this book." : "The synopsis could not be loaded right now.")}
      </p>
      {data?.year && <p className="book-details__note">First published in {data.year}</p>}
    </>
  );
}

function FreeBook({ entry, catalog }: { entry: CatalogBook; catalog: Catalog }) {
  const book = toBook(entry);
  const byAuthor = catalog.byAuthor(entry.author, entry.id, 20);
  const genre = entry.genres[0];
  const similar = genre
    ? catalog
        .browse({ genre }, 0, 21)
        .books.filter((other) => other.id !== book.id).slice(0, 20)
    : [];

  usePageTitle(book.title);

  return (
    <>
      <Details
        book={book}
        tags={
          <>
            {entry.genres.map((id) => (
              <Link key={id} href={`/library?genre=${id}`} className="hero__genre">
                {genres[id]}
              </Link>
            ))}
          </>
        }
        actions={
          <>
            <ReadLink book={book} />
            <SaveButton book={book} />
            <a href={`/api/books/${book.id}/epub`} download={`${entry.title.slice(0, 80)}.epub`} className="secondary-button">
              Download EPUB
            </a>
          </>
        }
      >
        <Synopsis book={entry} />
        {entry.subjects.length > 0 && (
          <p className="book-details__note">Subjects: {entry.subjects.join(", ")}</p>
        )}
        {entry.downloads > 0 && (
          <p className="book-details__note">
            Downloaded {entry.downloads.toLocaleString("en")} times in 30 days on Project Gutenberg
          </p>
        )}
      </Details>
      {byAuthor.length > 0 && <BookRow title={`More by ${entry.author}`} books={byAuthor} />}
      {genre && similar.length > 0 && (
        <BookRow title={`Popular in ${genres[genre]}`} books={similar} href={`/library?genre=${genre}`} />
      )}
    </>
  );
}

const openLibraryLabels = {
  public: "Read on Open Library",
  borrowable: "Borrow on Open Library",
  none: "View on Open Library",
};

function ModernBook({ id }: { id: string }) {
  const { status, data: work } = useAsync(() => getWork(id));
  usePageTitle(work?.book.title);

  if (status === "loading") return <p className="book-details__note">Loading book...</p>;
  if (work === null) return <BookNotFound />;
  if (!work) {
    return (
      <div className="search-empty">
        <p>Open Library could not be reached. Please try again later.</p>
      </div>
    );
  }
  return (
    <Details
      book={work.book}
      tags={<span className="hero__genre">Not readable on Folio</span>}
      actions={
        <>
          <a href={`https://openlibrary.org/works/${id}`} className="primary-button">
            {openLibraryLabels[work.access ?? "none"]}
          </a>
          <SaveButton book={work.book} />
        </>
      }
    >
      {work.access === "borrowable" && (
        <p className="book-details__note">
          Borrowing is free with an Open Library account. Pick an edition there to check its
          language and whether a copy is available.
        </p>
      )}
      <p className="book-details__synopsis">
        {work.description ?? "No synopsis is available for this book."}
      </p>
      {work.year && <p className="book-details__note">First published in {work.year}</p>}
      {work.subjects.length > 0 && (
        <p className="book-details__note">Subjects: {work.subjects.join(", ")}</p>
      )}
    </Details>
  );
}

function CatalogBookPage({ id }: { id: string }) {
  const { status, catalog } = useCatalog();
  if (!catalog) return <CatalogMessage failed={status === "error"} />;
  const entry = catalog.find(id);
  return entry ? <FreeBook entry={entry} catalog={catalog} /> : <BookNotFound />;
}

export default function BookPage() {
  const id = useSearchParams().get("id") ?? "";
  return isWorkId(id) ? <ModernBook key={id} id={id} /> : <CatalogBookPage key={id} id={id} />;
}

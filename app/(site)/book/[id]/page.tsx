import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ReadLink, SaveButton } from "@/app/components/bookActions";
import BookCover from "@/app/components/bookCover";
import BookRow from "@/app/components/bookRow";
import {
  browseBooks,
  getBooksByAuthor,
  getCatalogBook,
  toBook,
  type CatalogBook,
} from "@/app/lib/catalog";
import { genres } from "@/app/lib/genres";
import { findSynopsis, getWork, isWorkId } from "@/app/lib/openLibrary";
import type { Book } from "@/app/lib/types";

type Props = PageProps<"/book/[id]">;

async function loadWork(id: string) {
  return getWork(id).catch((error: unknown) => {
    console.error(`Open Library work ${id} failed:`, error);
    return "unavailable" as const;
  });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const book = getCatalogBook(id);
  if (book) return { title: book.title };
  const work = isWorkId(id) ? await loadWork(id) : null;
  return { title: work && work !== "unavailable" ? work.book.title : "Book" };
}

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

async function Synopsis({ book }: { book: CatalogBook }) {
  const result = await findSynopsis(book.title, book.author).catch((error: unknown) => {
    console.error(`Synopsis for book ${book.id} failed:`, error);
    return null;
  });
  return (
    <>
      <p className="book-details__synopsis">
        {result?.description ??
          (result ? "No synopsis is available for this book." : "The synopsis could not be loaded right now.")}
      </p>
      {result?.year && <p className="book-details__note">First published in {result.year}</p>}
    </>
  );
}

function FreeBook({ entry }: { entry: CatalogBook }) {
  const book = toBook(entry);
  const byAuthor = getBooksByAuthor(entry.author, entry.id, 20);
  const genre = entry.genres[0];
  const similar = genre
    ? browseBooks({ genre }, 0, 21).books.filter((other) => other.id !== book.id).slice(0, 20)
    : [];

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
            <a href={`/api/books/${book.id}/epub`} download className="secondary-button">
              Download EPUB
            </a>
          </>
        }
      >
        <Suspense fallback={<p className="book-details__note">Loading synopsis...</p>}>
          <Synopsis book={entry} />
        </Suspense>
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

async function ModernBook({ id }: { id: string }) {
  const work = await loadWork(id);
  if (work === null) notFound();
  if (work === "unavailable") {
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

async function BookContent({ params }: Pick<Props, "params">) {
  const { id } = await params;
  const entry = getCatalogBook(id);
  if (entry) return <FreeBook entry={entry} />;
  if (isWorkId(id)) return <ModernBook id={id} />;
  notFound();
}

export default function BookPage({ params }: Props) {
  return (
    <main className="book-shelves book-shelves--page">
      <Suspense fallback={<p className="book-details__note">Loading book...</p>}>
        <BookContent params={params} />
      </Suspense>
    </main>
  );
}

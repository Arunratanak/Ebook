import Link from "next/link";
import type { BookKind } from "../lib/catalog";
import { genres, type Genre } from "../lib/genres";
import { getServerCatalog } from "../lib/serverCatalog";
import BookRow from "./bookRow";

const ROW_LENGTH = 20;

type KindPageProps = { title: string; kind: BookKind; rows: Genre[] };

/** Carousels for all fiction or all non-fiction, one per genre. */
export default function KindPage({ title, kind, rows }: KindPageProps) {
  const catalog = getServerCatalog();
  const popular = catalog.browse({ kind }, 0, ROW_LENGTH);

  return (
    <main className="book-shelves book-shelves--page">
      <header className="page-header">
        <h1 className="page-header__title">{title}</h1>
        <p className="page-header__count">
          <Link href={`/library?type=${kind}`}>Browse all {popular.total.toLocaleString("en")} books</Link>
        </p>
      </header>
      <BookRow title={`Popular ${title.toLowerCase()}`} books={popular.books} href={`/library?type=${kind}`} />
      {rows.map((genre) => (
        <BookRow
          key={genre}
          title={genres[genre]}
          books={catalog.browse({ kind, genre }, 0, ROW_LENGTH).books}
          href={`/library?type=${kind}&genre=${genre}`}
        />
      ))}
    </main>
  );
}

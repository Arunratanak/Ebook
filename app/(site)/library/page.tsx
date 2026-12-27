import type { Metadata } from "next";
import Form from "next/form";
import { Suspense } from "react";
import BookGrid from "@/app/components/bookGrid";
import OpenFileButton from "@/app/components/openFileButton";
import Pagination, { PAGE_SIZE, parsePage } from "@/app/components/pagination";
import { browseBooks, type BookKind, type SortOrder } from "@/app/lib/catalog";
import { genres, isGenre } from "@/app/lib/genres";

export const metadata: Metadata = { title: "Library" };

type Props = PageProps<"/library">;

const kinds: Record<BookKind, string> = { fiction: "Fiction", "non-fiction": "Non-fiction" };
const sorts: Record<SortOrder, string> = {
  popular: "Most popular",
  newest: "Newest on Gutenberg",
  title: "Title A–Z",
};

async function LibraryResults({ searchParams }: Pick<Props, "searchParams">) {
  const params = await searchParams;
  const kind = params.type === "fiction" || params.type === "non-fiction" ? params.type : undefined;
  const genre = typeof params.genre === "string" && isGenre(params.genre) ? params.genre : undefined;
  const sort = params.sort === "newest" || params.sort === "title" ? params.sort : "popular";
  const page = parsePage(params.page);
  const { total, books } = browseBooks({ kind, genre, sort }, (page - 1) * PAGE_SIZE, PAGE_SIZE);

  const hrefFor = (target: number) => {
    const query = new URLSearchParams();
    if (kind) query.set("type", kind);
    if (genre) query.set("genre", genre);
    if (sort !== "popular") query.set("sort", sort);
    if (target > 1) query.set("page", String(target));
    return `/library?${query}`;
  };

  return (
    <>
      {/* Keyed so the fields follow the URL when it changes by other means. */}
      <Form key={`${kind}-${genre}-${sort}`} action="/library" className="search-form">
        <select name="type" aria-label="Type" defaultValue={kind ?? ""} className="search-form__select">
          <option value="">Fiction and non-fiction</option>
          {Object.entries(kinds).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select name="genre" aria-label="Genre" defaultValue={genre ?? ""} className="search-form__select">
          <option value="">All genres</option>
          {Object.entries(genres).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select name="sort" aria-label="Sort by" defaultValue={sort} className="search-form__select">
          {Object.entries(sorts).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <button type="submit" className="search-form__button">
          Apply
        </button>
      </Form>

      <p className="result-count">{total.toLocaleString("en")} books</p>
      {books.length > 0 ? (
        <BookGrid books={books} />
      ) : (
        <div className="search-empty">
          <p>No books here. Try other filters.</p>
        </div>
      )}
      <Pagination page={page} total={total} hrefFor={hrefFor} />
    </>
  );
}

export default function LibraryPage({ searchParams }: Props) {
  return (
    <main className="search-dashboard">
      <header className="page-header">
        <h1 className="page-header__title">Library</h1>
        <OpenFileButton />
      </header>
      <Suspense fallback={<p className="result-count">Loading books...</p>}>
        <LibraryResults searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

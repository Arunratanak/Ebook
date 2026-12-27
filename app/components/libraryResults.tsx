"use client";

import Form from "next/form";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import type { BookKind, SortOrder } from "../lib/catalog";
import { useCatalog } from "../lib/clientCatalog";
import { genres, isGenre } from "../lib/genres";
import BookGrid from "./bookGrid";
import CatalogMessage from "./catalogMessage";
import Pagination, { PAGE_SIZE, parsePage } from "./pagination";

const kinds: Record<BookKind, string> = { fiction: "Fiction", "non-fiction": "Non-fiction" };
const sorts: Record<SortOrder, string> = {
  popular: "Most popular",
  newest: "Newest on Gutenberg",
  title: "Title A–Z",
};

export default function LibraryResults() {
  const params = useSearchParams();
  const { status, catalog } = useCatalog();
  const type = params.get("type");
  const genreParam = params.get("genre") ?? "";
  const sortParam = params.get("sort");
  const kind = type === "fiction" || type === "non-fiction" ? type : undefined;
  const genre = isGenre(genreParam) ? genreParam : undefined;
  const sort = sortParam === "newest" || sortParam === "title" ? sortParam : "popular";
  const page = parsePage(params.get("page"));
  const results = useMemo(
    () => catalog?.browse({ kind, genre, sort }, (page - 1) * PAGE_SIZE, PAGE_SIZE),
    [catalog, kind, genre, sort, page],
  );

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

      {!results && <CatalogMessage failed={status === "error"} />}
      {results && (
        <>
          <p className="result-count">{results.total.toLocaleString("en")} books</p>
          {results.books.length > 0 ? (
            <BookGrid books={results.books} />
          ) : (
            <div className="search-empty">
              <p>No books here. Try other filters.</p>
            </div>
          )}
          <Pagination page={page} total={results.total} hrefFor={hrefFor} />
        </>
      )}
    </>
  );
}

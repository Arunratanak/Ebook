"use client";

import Form from "next/form";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { useCatalog } from "../lib/clientCatalog";
import { searchOpenLibrary } from "../lib/openLibrary";
import { useAsync } from "../lib/useAsync";
import BookGrid from "./bookGrid";
import CatalogMessage from "./catalogMessage";
import Pagination, { PAGE_SIZE, parsePage } from "./pagination";

const MODERN_LIMIT = 12;

function OpenLibraryResults({ query }: { query: string }) {
  const { status, data: books } = useAsync(() => searchOpenLibrary(query, MODERN_LIMIT));
  if (status === "error") return <p className="result-count">Open Library could not be reached.</p>;
  if (!books) return <p className="result-count">Searching Open Library...</p>;
  if (books.length === 0) return <p className="result-count">Nothing found on Open Library.</p>;
  return <BookGrid books={books} />;
}

export default function SearchResults() {
  const params = useSearchParams();
  const { status, catalog } = useCatalog();
  const query = (params.get("q") ?? "").trim().slice(0, 200);
  const page = parsePage(params.get("page"));
  const results = useMemo(
    () => (query ? catalog?.search(query, (page - 1) * PAGE_SIZE, PAGE_SIZE) : undefined),
    [catalog, query, page],
  );

  return (
    <>
      <Form key={query} action="/search" className="search-form" role="search">
        <input
          type="search"
          name="q"
          defaultValue={query}
          maxLength={200}
          autoFocus={!query}
          placeholder="Search by title, author, genre or subject"
          aria-label="Search books"
          className="search-form__input"
        />
        <button type="submit" className="search-form__button">
          Search
        </button>
      </Form>

      {query && (
        <>
          <section className="search-section" aria-labelledby="free-results">
            <h2 id="free-results">Free to read here</h2>
            {!results && <CatalogMessage failed={status === "error"} />}
            {results && (
              <>
                <p className="result-count">
                  {results.total === 1 ? "1 book" : `${results.total.toLocaleString("en")} books`} for “{query}”
                </p>
                <BookGrid books={results.books} />
                <Pagination
                  page={page}
                  total={results.total}
                  hrefFor={(target) => `/search?${new URLSearchParams({ q: query, page: String(target) })}`}
                />
              </>
            )}
          </section>

          {page === 1 && (
            <section className="search-section" aria-labelledby="modern-results">
              <h2 id="modern-results">More on Open Library</h2>
              <p className="result-count">
                These can’t be read on Folio, but you can borrow the ones marked “Borrow” from Open Library.
              </p>
              <OpenLibraryResults key={query} query={query} />
            </section>
          )}
        </>
      )}
    </>
  );
}

import type { Metadata } from "next";
import Form from "next/form";
import { Suspense } from "react";
import BookGrid from "@/app/components/bookGrid";
import Pagination, { PAGE_SIZE, parsePage } from "@/app/components/pagination";
import { searchBooks } from "@/app/lib/catalog";
import { searchOpenLibrary } from "@/app/lib/openLibrary";

export const metadata: Metadata = { title: "Search" };

type Props = PageProps<"/search">;

const MODERN_LIMIT = 12;

async function OpenLibraryResults({ query }: { query: string }) {
  const books = await searchOpenLibrary(query, MODERN_LIMIT).catch((error: unknown) => {
    console.error("Open Library search failed:", error);
    return null;
  });
  if (books === null) return <p className="result-count">Open Library could not be reached.</p>;
  if (books.length === 0) return <p className="result-count">Nothing found on Open Library.</p>;
  return <BookGrid books={books} />;
}

async function SearchResults({ searchParams }: Pick<Props, "searchParams">) {
  const params = await searchParams;
  const query = (typeof params.q === "string" ? params.q : "").trim().slice(0, 200);
  const page = parsePage(params.page);
  const { total, books } = searchBooks(query, (page - 1) * PAGE_SIZE, PAGE_SIZE);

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
            <p className="result-count">
              {total === 1 ? "1 book" : `${total.toLocaleString("en")} books`} for “{query}”
            </p>
            <BookGrid books={books} />
            <Pagination
              page={page}
              total={total}
              hrefFor={(target) => `/search?${new URLSearchParams({ q: query, page: String(target) })}`}
            />
          </section>

          {page === 1 && (
            <section className="search-section" aria-labelledby="modern-results">
              <h2 id="modern-results">More on Open Library</h2>
              <p className="result-count">These can’t be read on Folio, but you can borrow the ones marked “Borrow” from Open Library.</p>
              <Suspense key={query} fallback={<p className="result-count">Searching Open Library...</p>}>
                <OpenLibraryResults query={query} />
              </Suspense>
            </section>
          )}
        </>
      )}
    </>
  );
}

export default function SearchPage({ searchParams }: Props) {
  return (
    <main className="search-dashboard">
      <header className="page-header">
        <h1 className="page-header__title">Search</h1>
      </header>
      <Suspense fallback={<p className="result-count">Loading...</p>}>
        <SearchResults searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

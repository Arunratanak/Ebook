import type { Metadata } from "next";
import { Suspense } from "react";
import SearchResults from "@/app/components/searchResults";

export const metadata: Metadata = { title: "Search" };

export default function SearchPage() {
  return (
    <main className="search-dashboard">
      <header className="page-header">
        <h1 className="page-header__title">Search</h1>
      </header>
      <Suspense fallback={<p className="result-count">Loading...</p>}>
        <SearchResults />
      </Suspense>
    </main>
  );
}

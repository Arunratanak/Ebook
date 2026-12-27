import type { Metadata } from "next";
import { Suspense } from "react";
import LibraryResults from "@/app/components/libraryResults";
import OpenFileButton from "@/app/components/openFileButton";

export const metadata: Metadata = { title: "Library" };

export default function LibraryPage() {
  return (
    <main className="search-dashboard">
      <header className="page-header">
        <h1 className="page-header__title">Library</h1>
        <OpenFileButton />
      </header>
      <Suspense fallback={<p className="result-count">Loading books...</p>}>
        <LibraryResults />
      </Suspense>
    </main>
  );
}

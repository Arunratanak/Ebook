import type { Metadata } from "next";
import { Suspense } from "react";
import BookPage from "@/app/components/bookPage";

export const metadata: Metadata = { title: "Book" };

export default function Page() {
  return (
    <main className="book-shelves book-shelves--page">
      <Suspense fallback={<p className="book-details__note">Loading book...</p>}>
        <BookPage />
      </Suspense>
    </main>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import ReaderPage from "../components/readerPage";

export const metadata: Metadata = { title: "Reader" };

export default function ReadPage() {
  return (
    <Suspense
      fallback={
        <div className="reader reader--message">
          <p>Opening book...</p>
        </div>
      }
    >
      <ReaderPage />
    </Suspense>
  );
}

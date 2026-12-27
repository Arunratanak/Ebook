"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getLocalBook, type LocalBook } from "../lib/localBooks";
import ReaderDashboard from "./readerDashboard";

/** Opens a file that was stored in this browser. */
export default function LocalReader({ id }: { id: string }) {
  // Undefined while loading, null if the file is not in this browser.
  const [localBook, setLocalBook] = useState<LocalBook | null>();

  useEffect(() => {
    let cancelled = false;
    getLocalBook(id)
      .catch(() => undefined)
      .then((found) => {
        if (!cancelled) setLocalBook(found ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (localBook) return <ReaderDashboard book={localBook.book} file={localBook.file} />;

  return (
    <div className="reader reader--message">
      <p>{localBook === null ? "This file is not in this browser. Open it again to read it." : "Opening book..."}</p>
      {localBook === null && (
        <Link href="/saved" className="search-back">
          Go to My files
        </Link>
      )}
    </div>
  );
}

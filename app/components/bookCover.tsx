"use client";

import { useState } from "react";
import type { Book } from "../lib/types";

/** Decorative: always place it next to, or inside a link with, the title. */
export default function BookCover({ book, eager = false }: { book: Book; eager?: boolean }) {
  const [failed, setFailed] = useState(false);

  return (
    <span className="book-card__cover">
      {book.coverUrl && !failed ? (
        // Covers are already small, and next/image would only add a proxy step.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={book.coverUrl}
          alt=""
          loading={eager ? "eager" : "lazy"}
          className="book-card__image"
          onError={() => setFailed(true)}
          // An image can fail before React attaches onError.
          ref={(image) => {
            if (image?.complete && image.naturalWidth === 0 && image.currentSrc) setFailed(true);
          }}
        />
      ) : (
        <span className="book-card__placeholder">{book.title}</span>
      )}
    </span>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ACCEPTED_FILES, importFile } from "../lib/importFile";
import { readHref } from "../lib/types";

type OpenFileButtonProps = {
  /** Shows a round plus button, for the navigation bar. */
  iconOnly?: boolean;
};

export default function OpenFileButton({ iconOnly = false }: OpenFileButtonProps) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");

  const open = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Lets the same file be chosen again after an error.
    event.target.value = "";
    if (!file) return;

    setError("");
    setOpening(true);
    try {
      router.push(readHref(await importFile(file)));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "This file can’t be opened.");
    } finally {
      setOpening(false);
    }
  };

  return (
    <div className={`open-file ${iconOnly ? "open-file--icon" : ""}`}>
      <input ref={input} type="file" accept={ACCEPTED_FILES} hidden onChange={open} aria-label="Book file" />
      <button
        type="button"
        className={iconOnly ? "add-button" : "secondary-button"}
        aria-label={iconOnly ? "Open your own file" : undefined}
        title={iconOnly ? "Open your own file" : undefined}
        aria-busy={opening}
        disabled={opening}
        onClick={() => input.current?.click()}
      >
        {iconOnly ? (
          <svg aria-hidden="true" viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M8 3v10M3 8h10" />
          </svg>
        ) : opening ? (
          "Opening..."
        ) : (
          "Open a file"
        )}
      </button>
      {error && (
        <div className="open-file__message">
          <p role="alert">{error}</p>
          {iconOnly && (
            <button type="button" className="open-file__close" aria-label="Close message" onClick={() => setError("")}>
              ×
            </button>
          )}
        </div>
      )}
    </div>
  );
}

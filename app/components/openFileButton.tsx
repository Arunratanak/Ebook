"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ACCEPTED_FILES, importFile } from "../lib/importFile";
import { readHref } from "../lib/types";

export default function OpenFileButton() {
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
    <div className="open-file">
      <input ref={input} type="file" accept={ACCEPTED_FILES} hidden onChange={open} aria-label="Book file" />
      <button
        type="button"
        className="secondary-button"
        disabled={opening}
        onClick={() => input.current?.click()}
      >
        {opening ? "Opening..." : "Open a file"}
      </button>
      {error && (
        <p role="alert" className="open-file__message">
          {error}
        </p>
      )}
    </div>
  );
}

"use client";

import type { FormEvent } from "react";

type SearchResult = { cfi: string; excerpt: { pre: string; match: string; post: string } };
export type SearchGroup = { label: string; subitems: SearchResult[] };

export type BookSearch = {
  query: string;
  status: "searching" | "done" | "error";
  /** How much of the book has been searched, from 0 to 1. */
  progress: number;
  total: number;
  groups: SearchGroup[];
  /** True if there were too many results to show. */
  isCut: boolean;
  /** True if the file only has pictures of its pages. */
  hasNoText: boolean;
};

function describe({ query, status, progress, total, isCut, hasNoText }: BookSearch): string {
  if (status === "error") return "The search did not work. Please try again.";
  if (hasNoText) return "This file has no text to search. Its pages are probably scanned pictures.";
  const count = `${total}${isCut ? "+" : ""} ${total === 1 ? "result" : "results"} for “${query}”`;
  return status === "searching" ? `${count} · searching, ${Math.round(progress * 100)}%` : count;
}

type BookSearchPanelProps = {
  id: string;
  search: BookSearch | null;
  onSearch: (query: string) => void;
  onOpen: (cfi: string) => void;
  onClose: () => void;
};

export default function BookSearchPanel({ id, search, onSearch, onOpen, onClose }: BookSearchPanelProps) {
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get("query") ?? "").trim();
    if (query) onSearch(query);
  };

  return (
    <section id={id} className="reader-panel" aria-label="Search in this book">
      <header className="reader-panel__header">
        <h2>Search in this book</h2>
        <button type="button" className="reader__nav" aria-label="Close search" onClick={onClose}>
          ×
        </button>
      </header>
      <form className="book-search" role="search" onSubmit={submit}>
        <input
          type="search"
          name="query"
          aria-label="Words to find"
          placeholder="Words to find"
          maxLength={100}
          defaultValue={search?.query}
          autoFocus={!search}
        />
        <button type="submit" className="reader__size">
          Find
        </button>
      </form>

      {search && (
        <p role="status" className="reader-panel__empty">
          {describe(search)}
        </p>
      )}
      {search?.groups.map((group, index) => (
        <div key={index} className="notebook__chapter">
          {group.label && <h3>{group.label}</h3>}
          <ul>
            {group.subitems.map(({ cfi, excerpt }) => (
              <li key={cfi} className="book-search__item">
                <button type="button" className="notebook__open" onClick={() => onOpen(cfi)}>
                  {excerpt.pre}
                  <mark>{excerpt.match}</mark>
                  {excerpt.post}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

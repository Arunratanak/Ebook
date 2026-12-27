"use client";

import { useState } from "react";
import { exportNotes, type Highlight, type NoteItem } from "../lib/notes";
import type { Book } from "../lib/types";

const filters = { all: "All", highlight: "Highlights", note: "Notes", bookmark: "Bookmarks" } as const;
type Filter = keyof typeof filters;

function matches(item: NoteItem, filter: Filter, color: string | null): boolean {
  if (color && (item.type !== "highlight" || item.color !== color)) return false;
  if (filter === "note") return item.type === "highlight" && item.note !== "";
  return filter === "all" || item.type === filter;
}

function groupByChapter(items: NoteItem[]): { chapter: string; items: NoteItem[] }[] {
  const groups: { chapter: string; items: NoteItem[] }[] = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (last?.chapter === item.chapter) last.items.push(item);
    else groups.push({ chapter: item.chapter, items: [item] });
  }
  return groups;
}

type NotebookPanelProps = {
  id: string;
  book: Book;
  /** In reading order. */
  items: NoteItem[];
  fixedPages: boolean;
  onOpen: (item: NoteItem) => void;
  onEdit: (item: Highlight) => void;
  onDelete: (item: NoteItem) => void;
  onClose: () => void;
};

export default function NotebookPanel({
  id,
  book,
  items,
  fixedPages,
  onOpen,
  onEdit,
  onDelete,
  onClose,
}: NotebookPanelProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const [pickedColor, setColor] = useState<string | null>(null);
  const colors = [...new Set(items.flatMap((item) => (item.type === "highlight" ? [item.color] : [])))];
  // The last highlight of a color may have been deleted.
  const color = pickedColor && colors.includes(pickedColor) ? pickedColor : null;
  const shown = items.filter((item) => matches(item, filter, color));

  return (
    <section id={id} className="reader-panel" aria-label="Notebook">
      <header className="reader-panel__header">
        <h2>Notebook</h2>
        <button type="button" className="reader__nav" aria-label="Close notebook" onClick={onClose}>
          ×
        </button>
      </header>

      {items.length === 0 && (
        <p className="reader-panel__empty">
          {fixedPages
            ? "Nothing here yet. Select some text to highlight it or add a note, or use the bookmark button to save a page. Scanned pages and comics are pictures, so they have no text to select."
            : "Nothing here yet. Select some text to highlight it or add a note, or use the bookmark button to save a page."}
        </p>
      )}

      {items.length > 0 && (
        <>
          <label className="reader-panel__field">
            <span>Show</span>
            <select
              className="search-form__select"
              value={filter}
              onChange={(event) => setFilter(event.target.value as Filter)}
            >
              {Object.entries(filters).map(([name, label]) => (
                <option key={name} value={name}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {colors.length > 1 && (
            <div role="group" aria-label="Filter by color" className="mark-menu__row">
              {colors.map((value) => (
                <button
                  key={value}
                  type="button"
                  className="mark-menu__color"
                  aria-label={`Only show ${value}`}
                  aria-pressed={color === value}
                  style={{ background: value }}
                  onClick={() => setColor(color === value ? null : value)}
                />
              ))}
            </div>
          )}

          {shown.length === 0 && <p className="reader-panel__empty">Nothing matches.</p>}
          {groupByChapter(shown).map((group) => (
            <div key={group.items[0].id} className="notebook__chapter">
              {group.chapter && <h3>{group.chapter}</h3>}
              <ul>
                {group.items.map((item) => (
                  <li
                    key={item.id}
                    className="notebook__item"
                    style={{ borderColor: item.type === "highlight" ? item.color : "var(--muted)" }}
                  >
                    <button type="button" className="notebook__open" onClick={() => onOpen(item)}>
                      {item.type === "bookmark" && <strong>Bookmark </strong>}
                      <span className="notebook__text">{item.text || "Saved page"}</span>
                      {item.type === "highlight" && item.note && <span className="notebook__note">{item.note}</span>}
                    </button>
                    <div className="notebook__actions">
                      {item.type === "highlight" && (
                        <button type="button" onClick={() => onEdit(item)}>
                          {item.note ? "Edit note" : "Add note"}
                        </button>
                      )}
                      <button type="button" onClick={() => onDelete(item)}>
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <button
            type="button"
            className="secondary-button reader-panel__reset"
            onClick={() => exportNotes(book, items)}
          >
            Export notes
          </button>
        </>
      )}
    </section>
  );
}

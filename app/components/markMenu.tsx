"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { markColors, markStyles, updateMarker, useMarker, type Highlight, type MarkStyle } from "../lib/notes";

export type MarkMenuPosition = CSSProperties | null;

type ColorPickerProps = { value: string; onInput: (color: string) => void; onPick: (color: string) => void };

/** Shows the browser's color picker, and picks the color when that closes. */
function ColorPicker({ value, onInput, onPick }: ColorPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  // React's onChange fires for every small move in the picker. The browser's
  // own change event fires once, at the end.
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const handleChange = () => onPick(input.value);
    input.addEventListener("change", handleChange);
    return () => input.removeEventListener("change", handleChange);
  }, [onPick]);

  return (
    <label className="mark-menu__picker" title="Choose your own color">
      <span aria-hidden="true">+</span>
      <span className="visually-hidden">Choose your own color</span>
      <input ref={inputRef} type="color" value={value} onChange={(event) => onInput(event.target.value)} />
    </label>
  );
}

function StyleIcon({ style }: { style: MarkStyle }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2">
      {style === "highlight" && <rect x="2" y="4" width="20" height="16" rx="2" fill="currentColor" stroke="none" opacity=".35" />}
      <text x="12" y="16" textAnchor="middle" fontSize="13" fill="currentColor" stroke="none">
        A
      </text>
      {style === "underline" && <path d="M3 21h18" />}
      {style === "squiggly" && <path d="M2 20q2.5-4 5 0t5 0 5 0 5 0" />}
      {style === "outline" && <rect x="2" y="3" width="20" height="18" rx="9" />}
    </svg>
  );
}

type MarkMenuProps = {
  /** The highlight being edited, or null for a new selection. */
  mark: Highlight | null;
  /** Null shows the menu along the bottom of the page. */
  position: MarkMenuPosition;
  onMark: (changes: { style: MarkStyle; color: string }) => void;
  /** Marks a new selection, ready for a note. */
  onAddNote: () => void;
  onNoteChange: (note: string) => void;
  onCopy: () => void;
  /** Missing if the selection is too long to look up. */
  onDefine?: () => void;
  onDelete: () => void;
  onClose: () => void;
};

export default function MarkMenu({
  mark,
  position,
  onMark,
  onAddNote,
  onNoteChange,
  onCopy,
  onDefine,
  onDelete,
  onClose,
}: MarkMenuProps) {
  const marker = useMarker();
  const style = mark?.style ?? marker.style;
  const colors = [...markColors, { name: "Your color", value: marker.custom }];

  const pickColor = (color: string) => {
    updateMarker({ color });
    onMark({ style, color });
  };
  const pickStyle = (next: MarkStyle) => {
    updateMarker({ style: next });
    if (mark) onMark({ style: next, color: mark.color });
  };

  return (
    <div
      role="group"
      aria-label={mark ? "Edit highlight" : "Highlight the selected text"}
      className={`mark-menu ${position ? "" : "mark-menu--docked"}`}
      style={position ?? undefined}
    >
      <div className="mark-menu__row">
        {colors.map(({ name, value }) => (
          <button
            key={name}
            type="button"
            className="mark-menu__color"
            aria-label={name}
            title={name}
            aria-pressed={mark ? mark.color === value : undefined}
            style={{ background: value }}
            onClick={() => pickColor(value)}
          />
        ))}
        <ColorPicker
          value={marker.custom}
          onInput={(custom) => updateMarker({ custom })}
          onPick={pickColor}
        />
      </div>
      <div className="mark-menu__row">
        {(Object.keys(markStyles) as MarkStyle[]).map((option) => (
          <button
            key={option}
            type="button"
            className="mark-menu__button"
            aria-label={markStyles[option]}
            title={markStyles[option]}
            aria-pressed={style === option}
            onClick={() => pickStyle(option)}
          >
            <StyleIcon style={option} />
          </button>
        ))}
        {!mark && (
          <button type="button" className="mark-menu__button" onClick={onAddNote}>
            Note
          </button>
        )}
        <button type="button" className="mark-menu__button" onClick={onCopy}>
          Copy
        </button>
        {onDefine && (
          <button type="button" className="mark-menu__button" onClick={onDefine}>
            Define
          </button>
        )}
      </div>
      {mark && (
        <>
          <textarea
            className="mark-menu__note"
            aria-label="Note"
            placeholder="Add a note"
            rows={3}
            maxLength={20_000}
            value={mark.note}
            onChange={(event) => onNoteChange(event.target.value)}
          />
          <div className="mark-menu__row mark-menu__row--end">
            <button type="button" className="mark-menu__button" onClick={onDelete}>
              Delete
            </button>
            <button type="button" className="mark-menu__button mark-menu__button--main" onClick={onClose}>
              Done
            </button>
          </div>
        </>
      )}
    </div>
  );
}

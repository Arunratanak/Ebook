"use client";

import { cleanWord, lookUp } from "../lib/dictionary";
import { useAsync } from "../lib/useAsync";

type DictionaryPanelProps = { word: string; language: string; onClose: () => void };

/** Give it a key, so that a new word is looked up again. */
export default function DictionaryPanel({ word, language, onClose }: DictionaryPanelProps) {
  const { status, data: entries } = useAsync(() => lookUp(word, language));
  const cleaned = cleanWord(word) || word;

  return (
    <section className="reader-panel" aria-label="Dictionary">
      <header className="reader-panel__header">
        <h2>Dictionary</h2>
        <button type="button" className="reader__nav" aria-label="Close dictionary" onClick={onClose}>
          ×
        </button>
      </header>

      <div role="status">
        {status === "loading" && <p className="reader-panel__empty">Looking up “{cleaned}”...</p>}
        {status === "error" && (
          <p className="reader-panel__empty">The dictionary could not be reached. Check your connection.</p>
        )}
        {entries?.length === 0 && <p className="reader-panel__empty">No definition was found for “{cleaned}”.</p>}
      </div>

      {entries?.map((entry, index) => (
        <div key={index} className="dictionary__entry">
          {entry.word !== entries[index - 1]?.word && <h3 className="dictionary__word">{entry.word}</h3>}
          <p className="dictionary__part">
            {entry.partOfSpeech}
            {entry.language !== "English" && ` · ${entry.language}`}
          </p>
          <ol>
            {entry.definitions.map((definition, position) => (
              <li key={position}>{definition}</li>
            ))}
          </ol>
        </div>
      ))}

      <p className="dictionary__source">
        From{" "}
        <a
          href={`https://en.wiktionary.org/wiki/${encodeURIComponent(entries?.[0]?.word ?? cleaned)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Wiktionary
        </a>{" "}
        (CC BY-SA)
      </p>
    </section>
  );
}

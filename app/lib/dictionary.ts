// Definitions from the English Wiktionary, which also explains words from
// other languages in English. Only the word itself is sent.

const API = "https://en.wiktionary.org/api/rest_v1/page/definition/";
const MAX_ENTRIES = 5;
const MAX_DEFINITIONS = 5;

type ApiEntry = { partOfSpeech?: string; language?: string; definitions?: { definition?: string }[] };
type ApiResponse = Record<string, ApiEntry[] | undefined>;

export type DictionaryEntry = { word: string; partOfSpeech: string; language: string; definitions: string[] };

async function fetchWord(word: string): Promise<ApiResponse | null> {
  const response = await fetch(API + encodeURIComponent(word), { signal: AbortSignal.timeout(12_000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Wiktionary returned ${response.status}`);
  return (await response.json()) as ApiResponse;
}

/** Reads HTML as plain text. Nothing in it is run or loaded. */
function parseHtml(html: string): HTMLElement {
  const { body } = new DOMParser().parseFromString(html, "text/html");
  body.querySelectorAll("style, script, link").forEach((element) => element.remove());
  return body;
}

function toEntries(word: string, response: ApiResponse | null, language: string) {
  if (!response) return { entries: [], base: undefined };
  const found = response[language] ?? response.en ?? Object.values(response)[0] ?? [];
  // Symbols shared by all languages are rarely what a reader wants.
  const specific = found.filter((entry) => entry.language !== "Translingual");
  let base: string | undefined;

  const entries = (specific.length > 0 ? specific : found).flatMap((entry): DictionaryEntry[] => {
    const bodies = (entry.definitions ?? []).map(({ definition }) => parseHtml(definition ?? ""));
    // For example "plural of whale". The meaning is under "whale".
    base ??= bodies
      .map((body) => body.querySelector(".form-of-definition-link a")?.textContent?.trim())
      .find((text) => text && text !== word);
    const definitions = bodies.map((body) => body.textContent?.replace(/\s+/g, " ").trim() ?? "").filter(Boolean);
    if (definitions.length === 0) return [];
    return [
      {
        word,
        partOfSpeech: entry.partOfSpeech ?? "",
        language: entry.language ?? "",
        definitions: definitions.slice(0, MAX_DEFINITIONS),
      },
    ];
  });
  return { entries: entries.slice(0, MAX_ENTRIES), base };
}

/** Removes the punctuation and possessive around selected words. */
export function cleanWord(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")
    .replace(/[’']s$/i, "")
    .replace(/’/g, "'");
}

/** An empty list means that Wiktionary does not have the word. */
export async function lookUp(text: string, language: string): Promise<DictionaryEntry[]> {
  const word = cleanWord(text);
  if (!word) return [];
  // The first word of a sentence has a capital, but its entry does not.
  const spellings = [...new Set([word.toLowerCase(), word])];
  const responses = await Promise.all(spellings.map(fetchWord));
  const results = spellings.map((spelling, index) => toEntries(spelling, responses[index], language));
  const entries = results.flatMap((result) => result.entries);

  const base = results.find((result) => result.base)?.base;
  if (base && !spellings.includes(base)) {
    // Still useful without the base word, so a failure here is not shown.
    const response = await fetchWord(base).catch(() => null);
    entries.push(...toEntries(base, response, language).entries);
  }
  return entries;
}

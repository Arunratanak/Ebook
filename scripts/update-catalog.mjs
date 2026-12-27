// Rebuilds data/catalog.json.gz from Project Gutenberg's official catalog feed.
// Run with: npm run update-catalog
import { mkdirSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";

const CATALOG_URL = "https://www.gutenberg.org/cache/epub/feeds/pg_catalog.csv.gz";
const TOP_URL = "https://www.gutenberg.org/browse/scores/top";

// Each genre lists the Gutenberg bookshelves that belong to it. A trailing "*"
// matches any shelf that starts with the text before it.
const genreShelves = {
  classics: ["Category: Classics of Literature"],
  romance: ["Category: Romance"],
  mystery: ["Category: Crime, Thrillers and Mystery"],
  "science-fiction-fantasy": ["Category: Science-Fiction & Fantasy"],
  horror: ["Gothic Fiction", "Horror"],
  adventure: ["Category: Adventure"],
  "historical-novels": ["Category: Historical Novels"],
  "short-stories": ["Category: Short Stories"],
  children: ["Category: Children & Young Adult Reading"],
  humour: ["Category: Humour"],
  poetry: ["Category: Poetry"],
  plays: ["Category: Plays/Films/Dramas"],
  biography: ["Category: Biographies"],
  history: ["Category: History - *"],
  philosophy: ["Category: Philosophy & Ethics"],
  science: ["Category: Science - *"],
  travel: ["Category: Travel Writing"],
  essays: ["Category: Essays, Letters & Speeches"],
  nature: ["Category: Nature/Gardening/Animals"],
  cooking: ["Category: Cooking & Drinking"],
};

const fictionShelves = new Set([
  "Category: Novels",
  "Category: Short Stories",
  "Category: Romance",
  "Category: Crime, Thrillers and Mystery",
  "Category: Science-Fiction & Fantasy",
  "Category: Historical Novels",
  "Category: Poetry",
  "Category: Plays/Films/Dramas",
]);

async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') field += char;
      else if (text[i + 1] === '"') field += text[++i];
      else quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else field += char;
  }
  if (field || row.length) rows.push([...row, field]);
  const [header, ...records] = rows;
  return records.map((record) => Object.fromEntries(header.map((name, i) => [name, record[i] ?? ""])));
}

const splitList = (value) => value.split(";").map((item) => item.trim()).filter(Boolean);

/** "Austen, Jane, 1775-1817" becomes "Jane Austen". */
function formatAuthor(authors) {
  // People with a role, such as [Translator], are not the author.
  const author = splitList(authors).find((name) => !name.includes("["));
  if (!author) return "";
  const parts = author
    .replace(/\([^)]*\)/g, "")
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part && !/\d/.test(part));
  // "Marcus Aurelius, Emperor of Rome" has a title where the first name would be.
  if (/^(emperor|empress|king|queen|saint|pope|bishop|archbishop|sir|lord|lady|baron|of) ?/i.test(parts[1] ?? "")) {
    return parts[0];
  }
  return parts.length > 1 ? `${parts[1]} ${parts[0]}` : (parts[0] ?? "");
}

function findGenres(shelves) {
  return Object.keys(genreShelves).filter((genre) =>
    genreShelves[genre].some((name) =>
      name.endsWith("*")
        ? shelves.some((shelf) => shelf.startsWith(name.slice(0, -1)))
        : shelves.includes(name),
    ),
  );
}

/** Download counts for the 100 most popular books of the last 30 days. */
function parseTopDownloads(html) {
  const section = html.split('id="books-last30"')[1]?.split("</ol>")[0] ?? "";
  const entries = section.matchAll(/href="\/ebooks\/(\d+)">[^<]*\((\d+)\)<\/a>/g);
  return new Map([...entries].map((match) => [Number(match[1]), Number(match[2])]));
}

const [csv, topPage] = await Promise.all([download(CATALOG_URL), download(TOP_URL)]);
const downloads = parseTopDownloads(topPage.toString("utf8"));
if (downloads.size < 50) throw new Error("Could not read the Gutenberg top 100 list");

const editions = new Map();
for (const row of parseCsv(gunzipSync(csv).toString("utf8"))) {
  if (row.Type !== "Text" || row.Language !== "en") continue;
  const id = Number(row["Text#"]);
  const title = row.Title.replace(/\s+/g, " ").trim();
  if (!id || !title) continue;

  const shelves = splitList(row.Bookshelves);
  const subjects = splitList(row.Subjects);
  const book = {
    id,
    title,
    author: formatAuthor(row.Authors),
    genres: findGenres(shelves),
    fiction:
      shelves.some((shelf) => fictionShelves.has(shelf)) ||
      subjects.some((subject) => /\bfiction$|\bstories$/i.test(subject)),
    subjects: [...new Set(subjects.map((subject) => subject.split(" -- ")[0]))].slice(0, 5),
    downloads: downloads.get(id) ?? 0,
  };

  // Gutenberg often has several editions of a book. Keep the most popular one,
  // or the oldest if none is in the top 100.
  const key = `${title}|${book.author}`.toLowerCase().replace(/[^\p{L}\p{N}|]+/gu, " ");
  const other = editions.get(key);
  if (!other || book.downloads > other.downloads || (book.downloads === other.downloads && id < other.id)) {
    editions.set(key, book);
  }
}

// Most popular first, then oldest first: Gutenberg started with the best-known books.
const books = [...editions.values()].sort((a, b) => b.downloads - a.downloads || a.id - b.id);
if (books.length < 10_000) throw new Error(`Only found ${books.length} books, so the feed format may have changed`);

mkdirSync("data", { recursive: true });
writeFileSync("data/catalog.json.gz", gzipSync(JSON.stringify(books), { level: 9 }));
console.log(`Saved ${books.length} books, ${downloads.size} with download counts.`);

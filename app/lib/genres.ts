/** Genre ids match the ones written by scripts/update-catalog.mjs. */
export const genres = {
  classics: "Classics",
  romance: "Romance",
  mystery: "Crime & Mystery",
  "science-fiction-fantasy": "Science Fiction & Fantasy",
  horror: "Gothic & Horror",
  adventure: "Adventure",
  "historical-novels": "Historical Novels",
  "short-stories": "Short Stories",
  children: "Children & Young Adult",
  humour: "Humour",
  poetry: "Poetry",
  plays: "Plays",
  biography: "Biography",
  history: "History",
  philosophy: "Philosophy",
  science: "Science",
  travel: "Travel",
  essays: "Essays & Letters",
  nature: "Nature",
  cooking: "Cooking",
} as const;

export type Genre = keyof typeof genres;

export function isGenre(value: string): value is Genre {
  return Object.hasOwn(genres, value);
}

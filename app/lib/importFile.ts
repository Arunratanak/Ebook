import { addLocalBook, getLocalBooks } from "./localBooks";

export const ACCEPTED_FILES = ".epub,.pdf,.mobi,.azw3,.fb2,.fbz,.cbz";

// See readerDashboard.tsx for why this is loaded from its public URL.
const FOLIATE_VIEW_MODULE: string = "/foliate-js/view.js";

const COVER_WIDTH = 240;

/** Text in book files can be a plain string or a map of languages. */
type LocalizedText = string | Record<string, string>;
type Contributor = LocalizedText | { name?: LocalizedText };

type ParsedBook = {
  metadata?: { title?: LocalizedText; author?: Contributor | Contributor[] };
  getCover?: () => Promise<Blob | null | undefined>;
  destroy?: () => void;
};

function toText(value: LocalizedText | null | undefined): string {
  const text = typeof value === "object" && value ? Object.values(value)[0] : value;
  return typeof text === "string" ? text.trim() : "";
}

function toAuthor(value: Contributor | Contributor[] | null | undefined): string {
  const author = Array.isArray(value) ? value[0] : value;
  if (typeof author === "object" && author && "name" in author) {
    return toText(author.name as LocalizedText);
  }
  return toText(author as LocalizedText | null | undefined);
}

/** A small copy of the cover, or null if the book has none. */
async function makeThumbnail(parsed: ParsedBook): Promise<string | null> {
  try {
    const cover = await parsed.getCover?.();
    if (!cover) return null;
    const image = await createImageBitmap(cover);
    const canvas = document.createElement("canvas");
    canvas.width = COVER_WIDTH;
    canvas.height = Math.min(COVER_WIDTH * 2, Math.round((image.height / image.width) * COVER_WIDTH));
    canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    return canvas.toDataURL("image/jpeg", 0.75);
  } catch {
    return null;
  }
}

/** Checks that the file is a book, stores it in this browser and returns its id. */
export async function importFile(file: File): Promise<string> {
  const existing = (await getLocalBooks()).find(
    (item) => item.file.name === file.name && item.file.size === file.size,
  );
  if (existing) return existing.id;

  const { makeBook } = (await import(
    /* webpackIgnore: true */ /* turbopackIgnore: true */ FOLIATE_VIEW_MODULE
  )) as { makeBook: (file: File) => Promise<ParsedBook> };

  let parsed: ParsedBook;
  try {
    parsed = await makeBook(file);
  } catch (error) {
    console.error("Could not read file:", error);
    throw new Error("This file can’t be opened. It may be damaged, copy-protected or not a supported book.");
  }

  const id = `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const book = {
    id,
    title: toText(parsed.metadata?.title) || file.name.replace(/\.[^.]+$/, ""),
    author: toAuthor(parsed.metadata?.author),
    coverUrl: await makeThumbnail(parsed),
    readable: true,
  };
  parsed.destroy?.();

  try {
    await addLocalBook({ id, book, file, addedAt: Date.now() });
  } catch (error) {
    console.error("Could not store file:", error);
    throw new Error("Your browser couldn’t store this file. It may be out of space or in private mode.");
  }
  return id;
}

# Folio

Folio is a dark, cinematic ebook browser and reader built with Next.js 16 and
React 19. It lists more than 60,000 free books, all readable in the browser.
There are no accounts: My List and reading progress stay in the browser.

## Where books come from

| Source | Used for |
|---|---|
| [Project Gutenberg](https://www.gutenberg.org) | The catalog, covers and EPUB files. Everything readable on Folio comes from here. |
| [Open Library](https://openlibrary.org) | Synopses, and details of modern books, which are listed in search but can't be read here. Books it lends are marked "Borrow". |
| The reader's own files | EPUB, PDF, MOBI, AZW3, FB2 and CBZ files opened from the device. They are kept in the browser (IndexedDB) and never uploaded. Scripts inside them are blocked. |

The catalog is a local copy of Project Gutenberg's official feed, stored in
`public/catalog.bin`, so browsing and searching don't depend on another
service. The browser downloads it once (about 3 MB) and searches it there. Refresh it, including the top 100 list, with:

```bash
npm run update-catalog
```

Gutenberg books are free of copyright in the United States. Check the rules of
other countries before publishing the site there.

## Routes

| Route | Purpose |
|---|---|
| `/` | Slideshow, Continue reading, My List, top 10 and genre carousels |
| `/fiction`, `/non-fiction` | Carousels by genre |
| `/library` | Every book, with `type`, `genre`, `sort` and `page` filters |
| `/search?q=` | Search by title, author, genre or subject |
| `/book?id=` | Book details. `id` is a Gutenberg number or an Open Library work id |
| `/manifest.webmanifest` | Lets phones install Folio. `app/components/installPrompt.tsx` offers it |
| `/read?id=` | Reader, using foliate-js (vendored in `public/foliate-js`). Fonts, themes, spacing and page layout are in `app/lib/readerSettings.ts`; highlights, notes and bookmarks are in `app/lib/notes.ts`; definitions come from Wiktionary (`app/lib/dictionary.ts`) |
| `/saved` | My List and files opened from the device |
| `/profile` | Reading history |
| `GET /api/books/<id>/epub` | Fetches a book's EPUB from Project Gutenberg (the Worker in `worker/index.ts`) |

## Cloudflare

This branch is the Cloudflare version. The pages are static files, and one small
Worker fetches books, because Project Gutenberg doesn't allow other sites'
pages to load its files directly.

```bash
npm run preview   # build, then run the whole site locally, including the Worker
npm run deploy    # build and publish (needs `npx wrangler login` first)
```

`npm run dev` is fine for working on pages, but Gutenberg books only open in the
reader with `npm run preview`.

## Not built yet

Highlights, definitions, reading stats, offline use (PWA) and
automated tests.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

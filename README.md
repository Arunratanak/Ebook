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
`data/catalog.json.gz`, so browsing and searching don't depend on another
service. Refresh it, including the top 100 list, with:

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
| `/book/[id]` | Book details. `id` is a Gutenberg number or an Open Library work id |
| `/read/[id]` | Reader, using foliate-js (vendored in `public/foliate-js`) |
| `/saved` | My List and files opened from the device |
| `/profile` | Reading history |
| `GET /api/books/[id]/epub` | Fetches a catalog book's EPUB from Project Gutenberg |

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

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

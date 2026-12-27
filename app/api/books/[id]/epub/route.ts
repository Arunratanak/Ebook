import { getCatalogBook } from "@/app/lib/catalog";

// Gutenberg does not allow cross-origin requests, so the reader gets books
// through this route. Only books in our catalog can be requested.
export async function GET(_request: Request, { params }: RouteContext<"/api/books/[id]/epub">) {
  const book = getCatalogBook((await params).id);
  if (!book) return Response.json({ error: "Book not found" }, { status: 404 });

  try {
    // Some books only exist in the older format.
    for (const format of ["epub3.images", "epub.images", "epub.noimages"]) {
      const file = await fetch(`https://www.gutenberg.org/ebooks/${book.id}.${format}`, {
        signal: AbortSignal.timeout(60_000),
      });
      if (file.ok && file.headers.get("content-type")?.includes("epub")) {
        const name = book.title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").slice(0, 80);
        return new Response(file.body, {
          headers: {
            "Content-Type": "application/epub+zip",
            "Content-Disposition": `attachment; filename="${name || book.id}.epub"`,
            "Cache-Control": "public, max-age=86400",
          },
        });
      }
      await file.body?.cancel();
    }
    return Response.json({ error: "This book has no EPUB file" }, { status: 404 });
  } catch (error) {
    console.error(`Could not fetch book ${book.id}:`, error);
    return Response.json({ error: "Project Gutenberg could not be reached" }, { status: 502 });
  }
}

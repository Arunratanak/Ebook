// Gutenberg does not allow cross-origin requests, so the reader gets books
// through this Worker. Everything else is served from static files.

const FORMATS = ["epub3.images", "epub.images", "epub.noimages"];
const DAY_IN_SECONDS = 86_400;

const worker = {
  async fetch(request: Request): Promise<Response> {
    const id = new URL(request.url).pathname.match(/^\/api\/books\/([1-9]\d{0,6})\/epub$/)?.[1];
    if (!id) return Response.json({ error: "Not found" }, { status: 404 });
    if (request.method !== "GET") return Response.json({ error: "Method not allowed" }, { status: 405 });

    try {
      // Some books only exist in the older formats.
      for (const format of FORMATS) {
        const file = await fetch(`https://www.gutenberg.org/ebooks/${id}.${format}`, {
          // Keeps a copy at Cloudflare, so popular books don't burden Gutenberg.
          cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": DAY_IN_SECONDS } },
        } as RequestInit);
        if (file.ok && file.headers.get("content-type")?.includes("epub")) {
          return new Response(file.body, {
            headers: {
              "Content-Type": "application/epub+zip",
              "Content-Disposition": "attachment",
              "Cache-Control": `public, max-age=${DAY_IN_SECONDS}`,
            },
          });
        }
        await file.body?.cancel();
      }
      return Response.json({ error: "This book has no EPUB file" }, { status: 404 });
    } catch (error) {
      console.error(`Could not fetch book ${id}:`, error);
      return Response.json({ error: "Project Gutenberg could not be reached" }, { status: 502 });
    }
  },
};

export default worker;

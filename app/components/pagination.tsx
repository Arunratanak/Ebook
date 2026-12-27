import Link from "next/link";

export const PAGE_SIZE = 36;

/** Reads a ?page= value, falling back to the first page. */
export function parsePage(value: string | string[] | undefined): number {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

type PaginationProps = { page: number; total: number; hrefFor: (page: number) => string };

export default function Pagination({ page, total, hrefFor }: PaginationProps) {
  const pages = Math.ceil(total / PAGE_SIZE);
  if (pages <= 1) return null;

  return (
    <nav aria-label="Pages" className="pagination">
      {page > 1 && (
        <Link href={hrefFor(Math.min(page - 1, pages))} className="secondary-button">
          ← Previous
        </Link>
      )}
      <span>
        Page {page.toLocaleString("en")} of {pages.toLocaleString("en")}
      </span>
      {page < pages && (
        <Link href={hrefFor(page + 1)} className="secondary-button">
          Next →
        </Link>
      )}
    </nav>
  );
}

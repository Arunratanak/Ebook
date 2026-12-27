import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import ReaderDashboard from "@/app/components/readerDashboard";
import { getCatalogBook, toBook } from "@/app/lib/catalog";

type Props = PageProps<"/read/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const book = getCatalogBook((await params).id);
  return { title: book ? `Reading ${book.title}` : "Book" };
}

async function Reader({ params }: Pick<Props, "params">) {
  const book = getCatalogBook((await params).id);
  if (!book) notFound();
  return <ReaderDashboard key={book.id} book={toBook(book)} />;
}

export default function ReadPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <div className="reader reader--message">
          <p>Opening book...</p>
        </div>
      }
    >
      <Reader params={params} />
    </Suspense>
  );
}

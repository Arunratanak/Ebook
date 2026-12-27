import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import LocalReader from "@/app/components/localReader";
import ReaderDashboard from "@/app/components/readerDashboard";
import { getCatalogBook, toBook } from "@/app/lib/catalog";
import { isLocalId } from "@/app/lib/types";

type Props = PageProps<"/read/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  if (isLocalId(id)) return { title: "Reading your file" };
  const book = getCatalogBook(id);
  return { title: book ? `Reading ${book.title}` : "Book" };
}

async function Reader({ params }: Pick<Props, "params">) {
  const { id } = await params;
  if (isLocalId(id)) return <LocalReader key={id} id={id} />;
  const book = getCatalogBook(id);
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

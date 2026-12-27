"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toBook } from "../lib/catalog";
import { useCatalog } from "../lib/clientCatalog";
import { getLocalBook } from "../lib/localBooks";
import { isLocalId } from "../lib/types";
import { useAsync } from "../lib/useAsync";
import { usePageTitle } from "../lib/usePageTitle";
import ReaderDashboard from "./readerDashboard";

type Message = { text: string; link?: { href: string; label: string } };

function ReaderMessage({ text, link }: Message) {
  return (
    <div className="reader reader--message">
      <p>{text}</p>
      {link && (
        <Link href={link.href} className="search-back">
          {link.label}
        </Link>
      )}
    </div>
  );
}

/** Opens a file that was stored in this browser. */
function LocalReader({ id }: { id: string }) {
  const { status, data } = useAsync(() => getLocalBook(id));
  usePageTitle(data?.book.title);

  if (status === "loading") return <ReaderMessage text="Opening book..." />;
  if (!data) {
    return (
      <ReaderMessage
        text="This file is not in this browser. Open it again to read it."
        link={{ href: "/saved", label: "Go to My files" }}
      />
    );
  }
  return <ReaderDashboard book={data.book} file={data.file} />;
}

function CatalogReader({ id }: { id: string }) {
  const { status, catalog } = useCatalog();
  const entry = catalog?.find(id);
  usePageTitle(entry?.title);

  if (status === "loading") return <ReaderMessage text="Opening book..." />;
  if (!entry) {
    return (
      <ReaderMessage
        text={catalog ? "This book could not be found." : "The book list could not be loaded."}
        link={{ href: "/library", label: "Go to the library" }}
      />
    );
  }
  return <ReaderDashboard book={toBook(entry)} />;
}

export default function ReaderPage() {
  const id = useSearchParams().get("id") ?? "";
  return isLocalId(id) ? <LocalReader key={id} id={id} /> : <CatalogReader key={id} id={id} />;
}

import Link from "next/link";

export default function NotFound() {
  return (
    <main className="reader reader--message">
      <h1>Page not found</h1>
      <Link href="/" className="search-back">
        ← Back to home
      </Link>
    </main>
  );
}

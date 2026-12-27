/** Shown in place of results until the catalog has been downloaded. */
export default function CatalogMessage({ failed }: { failed: boolean }) {
  return failed ? (
    <p role="alert" className="result-count">
      The book list could not be loaded. Check your connection and reload the page.
    </p>
  ) : (
    <p role="status" className="result-count">
      Loading books...
    </p>
  );
}

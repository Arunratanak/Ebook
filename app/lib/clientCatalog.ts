import { useEffect, useState } from "react";
import { Catalog, type CatalogBook } from "./catalog";

// A gzip file with a neutral extension, so no server tries to decompress it.
const CATALOG_URL = "/catalog.bin";

let pending: Promise<Catalog> | undefined;

function loadCatalog(): Promise<Catalog> {
  pending ??= fetch(CATALOG_URL)
    .then(async (response) => {
      if (!response.ok || !response.body) throw new Error(`Catalog returned ${response.status}`);
      const json = response.body.pipeThrough(new DecompressionStream("gzip"));
      return new Catalog((await new Response(json).json()) as CatalogBook[]);
    })
    .catch((error: unknown) => {
      pending = undefined; // Lets the next page try again.
      throw error;
    });
  return pending;
}

export type CatalogState = { status: "loading" | "error"; catalog?: undefined } | { status: "ready"; catalog: Catalog };

/** Downloads the catalog once per visit and shares it between pages. */
export function useCatalog(): CatalogState {
  const [state, setState] = useState<CatalogState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    loadCatalog().then(
      (catalog) => {
        if (!cancelled) setState({ status: "ready", catalog });
      },
      (error: unknown) => {
        console.error("Could not load the catalog:", error);
        if (!cancelled) setState({ status: "error" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}

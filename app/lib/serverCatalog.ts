import { readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { Catalog, type CatalogBook } from "./catalog";

let catalog: Catalog | undefined;

/** The catalog for pages that are generated during the build. */
export function getServerCatalog(): Catalog {
  if (!catalog) {
    const file = readFileSync(path.join(process.cwd(), "public", "catalog.bin"));
    catalog = new Catalog(JSON.parse(gunzipSync(file).toString("utf8")) as CatalogBook[]);
  }
  return catalog;
}

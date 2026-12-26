import { DB_NAME } from "./idb";

let decision: Promise<boolean> | null = null;

/**
 * Whether the gallery's IndexedDB cache already exists. `databases()` does not create a database;
 * opening the database directly would, so a first visit stays untouched.
 */
export function hasGalleryCache(): Promise<boolean> {
  if (decision) return decision;
  decision = (async () => {
    if (typeof indexedDB.databases !== "function") return true;
    try {
      const databases = await indexedDB.databases();
      return databases.some((database) => database.name === DB_NAME);
    } catch {
      return true;
    }
  })();
  return decision;
}

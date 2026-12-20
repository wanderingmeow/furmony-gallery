// Maps an image path to one stable signed URL, and keeps that map across visits in IndexedDB.
// Reads go through an in-memory Map. Writes are debounced, and only the paths changed since the last
// write go to the store.
import { IMG_URL_STORE, putMany, readAll } from "../idb";
import {
  coverCandidates,
  coverPathForUrl,
  resolveCoverUrl,
} from "../listingProviders";

let imageUrlMap: Map<string, string> | null = null;
const recentRaw = new Map<string, string>(); // path -> newest signed URL, for the error retry
let dirtyPaths: Set<string> | null = null; // paths added since the last write
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function loadMap(): Map<string, string> {
  if (!imageUrlMap) imageUrlMap = new Map();
  return imageUrlMap;
}

async function persistNow(): Promise<void> {
  const dirty = dirtyPaths;
  dirtyPaths = null;
  if (!dirty || dirty.size === 0) return;
  try {
    const map = loadMap();
    const entries: [string, string][] = [];
    for (const path of dirty) {
      const url = map.get(path);
      if (url) entries.push([path, url]);
    }
    await putMany(IMG_URL_STORE, entries);
  } catch {
    /* IndexedDB unavailable */
  }
}

function persist() {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistNow();
  }, 1000);
}

/** Put this path in the queue that the next write to IndexedDB takes. */
function markDirty(path: string): void {
  if (!dirtyPaths) dirtyPaths = new Set();
  dirtyPaths.add(path);
  persist();
}

// Load the saved map into memory. A saved URL beats a newer one from this session: the browser
// already holds the saved URL in its HTTP cache, so reusing it is what makes the picture load from
// cache on the next visit.
export async function initImageUrlMap(): Promise<void> {
  loadMap();
  try {
    const dbMap = await readAll<string, string>(IMG_URL_STORE);
    for (const [path, url] of dbMap) imageUrlMap!.set(path, url);
  } catch {
    /* IndexedDB unavailable */
  }
}

/**
 * The URL without its signature. The API signs the same path again on every request, so the path is
 * what identifies an image across visits. Anything that is not an http(s) URL, such as a `data:`
 * address, is returned unchanged.
 */
export function urlPath(raw: string): string {
  if (!/^https?:\/\//i.test(raw)) return raw;
  const q = raw.indexOf("?");
  return q === -1 ? raw : raw.slice(0, q);
}

/** The address a picture is asked at, without the parts a retry changes: signatures and mirror hosts. */
export function imageKey(url: string): string {
  return coverPathForUrl(url) ?? urlPath(url);
}

/**
 * The URL to put in `src`. The browser caches an image by its full URL, so the fresh signature the
 * API just handed out misses the cache even when the picture is already there. This returns the
 * first URL seen for the path, which the browser does have cached, and remembers it across visits.
 */
export function stableImageUrl(raw: string | undefined): string | undefined {
  if (!raw) return raw;

  // The fallback provider stores covers as relative paths. They are served from the CDN mirrors,
  // and the chosen mirror is kept in the same table, so a cover that failed on one host stays
  // away from it on later visits.
  const fallback = resolveCoverUrl(raw);
  if (fallback) {
    const map = loadMap();
    const memo = map.get(raw);
    if (memo) return memo;
    map.set(raw, fallback);
    markDirty(raw);
    return fallback;
  }

  const path = urlPath(raw);
  if (path === raw) return raw;
  recentRaw.set(path, raw);
  const map = loadMap();
  const memo = map.get(path);
  if (memo) return memo;
  map.set(path, raw);
  markDirty(path);
  return raw;
}

const SIGNED_RETRIES = 2;

function retryCount(img: HTMLImageElement, key: string): number {
  if (img.dataset.retryKey !== key) {
    img.dataset.retryKey = key;
    img.dataset.retry = "0";
  }
  return Number(img.dataset.retry || 0);
}

function advanceRetry(img: HTMLImageElement, tries: number): void {
  img.dataset.retry = String(tries + 1);
}

function rememberUrl(key: string, url: string): void {
  const map = loadMap();
  if (map.get(key) !== url) {
    map.set(key, url);
    markDirty(key);
  }
}

function retryFallbackCover(
  img: HTMLImageElement,
  src: string,
  raw: string,
): boolean {
  const tries = retryCount(img, raw);
  const candidates = coverCandidates(raw);
  if (tries >= candidates.length - 1) return false;

  const index = candidates.indexOf(src);
  const next =
    index === -1 ? candidates[0] : candidates[(index + 1) % candidates.length];
  if (next === src) return false;

  advanceRetry(img, tries);
  rememberUrl(raw, next);
  img.src = next;
  return true;
}

function retrySignedImage(img: HTMLImageElement, src: string): boolean {
  const path = urlPath(src);
  const tries = retryCount(img, path);
  if (tries >= SIGNED_RETRIES) return false;

  const fresh = recentRaw.get(path);
  const next = fresh && fresh !== src ? fresh : src;
  if (fresh) rememberUrl(path, fresh);
  advanceRetry(img, tries);
  if (next === src) return false;
  img.src = next;
  return true;
}

// A URL remembered from an earlier visit can expire. On a failed load, the newest signed URL seen for
// this path takes over this element, up to twice, and the map as well. Fallback covers rotate
// through the CDN mirrors instead, trying each one once. The return says whether another address
// was put on the element.
export function onImageError(e: Event): boolean {
  const img = e.target as HTMLImageElement;
  if (!img) return false;
  const src = img.currentSrc || img.src;

  const raw = coverPathForUrl(src);
  if (raw) return retryFallbackCover(img, src, raw);
  return retrySignedImage(img, src);
}

/**
 * Flush the map when the page goes away. Both events are registered, because mobile Safari fires
 * `pagehide` and often skips `beforeunload`. Only the first one writes: the flush is best-effort,
 * and starting it twice adds a second IndexedDB write and nothing else.
 */
export function flushUrlMapOnExit(): void {
  let flushed = false;
  const once = (): void => {
    if (flushed) return;
    flushed = true;
    const pending = persistTimer;
    if (!pending) return;
    clearTimeout(pending);
    persistTimer = null;
    void persistNow();
  };
  window.addEventListener("beforeunload", once);
  window.addEventListener("pagehide", once);
}

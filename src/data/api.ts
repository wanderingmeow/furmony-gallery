// src/data/api.ts - fetching only. The local cache lives in listingCache.ts.
import type { AdoptListing, AdoptListResponse } from "../model/types";
import {
  LISTING_PROVIDER,
  LIST_PAGE_SIZE,
  isListingResponse,
  listingRequestInit,
  listingRequestUrls,
  providerPaginates,
  seriesUrls,
  type ListKind,
  type ListingProvider,
} from "./listingProviders";
import { apiLanguage } from "../i18n/locale";
import { urlPath } from "./image";

// No timeout: it would have to fit the slowest download, so shorter aborts loads that were about to succeed.
const ATTEMPTS_PER_LIST = 3;

// The WAF in front of the site sometimes gets between the app and the API and returns a challenge
// page with no CORS header. The challenge clears on its own, so a retry that fires immediately
// gets the same page back. The second attempt starts after 400ms, and the third after 1200ms.
const RETRY_WAIT_MS = [400, 1200];

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

// The dev server and any build made with `VITE_MOCK=1` read saved copies from agent/*.json.
// Published builds use the selected listing provider.
async function fetchPage(
  kind: ListKind,
  provider: ListingProvider,
  lang: string,
  pageSize?: number,
  pageNum = 1,
  signal?: AbortSignal,
): Promise<AdoptListResponse> {
  if (import.meta.env.DEV || import.meta.env.VITE_MOCK) {
    const base = kind === "primary" ? "listings_sample" : "series_sample";
    const mockPath = `../../agent/${base}${lang === "zh" ? "" : `.${lang}`}.json`;
    const mockFiles = import.meta.glob<{ default: unknown }>([
      "../../agent/listings_sample.json",
      "../../agent/listings_sample.*.json",
      "../../agent/series_sample.json",
      "../../agent/series_sample.*.json",
    ]);
    const loadMock = (
      mockFiles as Record<
        string,
        (() => Promise<{ default: unknown }>) | undefined
      >
    )[mockPath];
    if (loadMock)
      return structuredClone((await loadMock()).default) as AdoptListResponse;
  }

  const urls = listingRequestUrls(provider, kind, pageSize, pageNum);
  const init = listingRequestInit(provider, lang);
  let lastErr: unknown;
  for (const url of urls) {
    try {
      const res = await fetch(url, { ...init, signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: unknown = await res.json();
      if (!isListingResponse(data)) throw new Error("invalid listing response");
      return data;
    } catch (e) {
      // A cancelled request is not a mirror failure, and the retry loop handles it.
      if (signal?.aborted) throw e;
      lastErr = e;
    }
  }
  throw new Error("no listing provider answered", { cause: lastErr });
}

function byKey<T>(key: (v: T) => number | string) {
  return (a: T, b: T) => {
    const x = key(a);
    const y = key(b);
    return x < y ? -1 : x > y ? 1 : 0;
  };
}

// The API gives the color list and the picture list no fixed order, so one listing can come
// back as [红, 蓝] and, on the next request, as [蓝, 红]. The chips and the gallery would
// shuffle on every visit, and the merge would treat every row as new.
export function sortColorsAndPictures(row: AdoptListing): AdoptListing {
  const colors = row.harmonyAdoptColorVos;
  if (colors)
    row.harmonyAdoptColorVos = [...colors].sort(byKey((c) => c.colorId ?? 0));
  const details = row.harmonyAdoptDetails;
  if (details)
    row.harmonyAdoptDetails = [...details].sort(
      byKey((d) => urlPath(d.detailPicture ?? "")),
    );
  return row;
}

/** The pages that a response leaves out. */
export function missingPages(
  total: number,
  pageSize = LIST_PAGE_SIZE,
): number[] {
  const pages: number[] = [];
  for (let pageNum = 2; (pageNum - 1) * pageSize < total; pageNum++)
    pages.push(pageNum);
  return pages;
}

async function fetchList(
  kind: ListKind,
  provider: ListingProvider,
  lang: string,
  signal?: AbortSignal,
): Promise<AdoptListing[]> {
  const first = await fetchPage(
    kind,
    provider,
    lang,
    LIST_PAGE_SIZE,
    1,
    signal,
  );
  const pages = [first];
  if (providerPaginates(provider)) {
    for (const pageNum of missingPages(first.total)) {
      pages.push(
        await fetchPage(kind, provider, lang, LIST_PAGE_SIZE, pageNum, signal),
      );
    }
  }
  return pages.flatMap((page) => page.rows).map(sortColorsAndPictures);
}

export async function withRetry<T>(
  attempts: number,
  load: (signal?: AbortSignal) => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    if (i > 0)
      await sleep(RETRY_WAIT_MS[Math.min(i - 1, RETRY_WAIT_MS.length - 1)]);
    try {
      return await load(signal);
    } catch (e) {
      lastErr = e;
      // Retrying an aborted request only fails the same way again.
      if (signal?.aborted) throw e;
    }
  }
  throw lastErr;
}

/** What a load brought back: the rows, and whether every list answered. A list can be empty because
 *  the site is empty, and that is worth merging. A list that never answered is a fact about the
 *  request, and it does not show which rows are missing. */
export interface ListAnswer<T> {
  rows: T[];
  complete: boolean;
}

/** One list's answer, with a failure kept apart from an empty list. */
export async function listAnswer<T>(
  load: () => Promise<T[]>,
  onMiss: (error: unknown) => void,
): Promise<ListAnswer<T>> {
  try {
    return { rows: await load(), complete: true };
  } catch (e) {
    onMiss(e);
    return { rows: [], complete: false };
  }
}

// Main row wins if the two lists ever overlap: the main list is what the site keeps updated.
function addDebutRows(
  mainRows: AdoptListing[],
  debutRows: AdoptListing[],
): AdoptListing[] {
  const mainIds = new Set(mainRows.map((l) => l.adoptId));
  return [...mainRows, ...debutRows.filter((l) => !mainIds.has(l.adoptId))];
}

// The fallback file already holds the merged shelf. The official provider keeps the debut list
// separate, and a failed debut request leaves the main list on screen.
export async function fetchAllListings(
  attempts = ATTEMPTS_PER_LIST,
  signal?: AbortSignal,
  lang = apiLanguage(),
  provider: ListingProvider = LISTING_PROVIDER,
): Promise<ListAnswer<AdoptListing>> {
  if (seriesUrls(provider).length === 0) {
    const rows = await withRetry(
      attempts,
      (s) => fetchList("primary", provider, lang, s),
      signal,
    );
    return { rows, complete: true };
  }

  const seriesPromise = listAnswer(
    () =>
      withRetry(
        attempts,
        (s) => fetchList("series", provider, lang, s),
        signal,
      ),
    (e) =>
      console.warn(
        "[api] new-works list failed; this load is half an answer",
        e,
      ),
  );
  const mainRows = await withRetry(
    attempts,
    (s) => fetchList("primary", provider, lang, s),
    signal,
  );
  const series = await seriesPromise;
  return {
    rows: series.complete ? addDebutRows(mainRows, series.rows) : mainRows,
    complete: series.complete,
  };
}

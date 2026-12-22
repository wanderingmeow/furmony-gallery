// src/data/api.ts - fetching only. The local cache lives in listingCache.ts.
import type { AdoptListing, AdoptListResponse } from "../model/types";
import {
  LISTING_PROVIDER,
  LIST_PAGE_SIZE,
  endpointRequestUrls,
  isListingResponse,
  listingEndpointGroups,
  listingRequestInit,
  providerPaginates,
  providerRowAdapter,
  type ListingProvider,
} from "./listingProviders";
import { apiLanguage } from "../i18n/locale";
import { sourceMeta } from "../model/listingSources";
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
async function loadMockSample(
  mockBase: string | undefined,
  lang: string,
): Promise<AdoptListResponse | null> {
  if (!mockBase || !(import.meta.env.DEV || import.meta.env.VITE_MOCK))
    return null;
  const mockPath = `../../agent/${mockBase}${lang === "zh" ? "" : `.${lang}`}.json`;
  // Every provider mock base ends in `_sample`; the full sample and its language copies are a
  // larger working file, not one of the provider fixtures, so they stay out of the bundle.
  const mockFiles = import.meta.glob<{ default: unknown }>([
    "../../agent/*_sample.json",
    "../../agent/*_sample.*.json",
    "!../../agent/listings_full_sample*.json",
  ]);
  const loadMock = (
    mockFiles as Record<
      string,
      (() => Promise<{ default: unknown }>) | undefined
    >
  )[mockPath];
  return loadMock
    ? (structuredClone((await loadMock()).default) as AdoptListResponse)
    : null;
}

function adaptListingResponse(
  provider: ListingProvider,
  data: AdoptListResponse,
): AdoptListResponse {
  const adapter = providerRowAdapter(provider);
  if (!adapter) return data;
  const rawRows = data.rows as unknown;
  if (!Array.isArray(rawRows)) throw new Error("invalid listing response");
  return { ...data, rows: adapter(rawRows) };
}

async function fetchPage(
  urls: readonly string[],
  provider: ListingProvider,
  lang: string,
  mockBase?: string,
  signal?: AbortSignal,
): Promise<AdoptListResponse> {
  const mock = await loadMockSample(mockBase, lang);
  if (mock) return adaptListingResponse(provider, mock);

  const init = listingRequestInit(provider, lang);
  let lastErr: unknown;
  for (const url of urls) {
    try {
      const res = await fetch(url, { ...init, signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: unknown = await res.json();
      if (!isListingResponse(data)) throw new Error("invalid listing response");
      return adaptListingResponse(provider, data);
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
  // Starfire's adapter preserves the shop's image order, so only sources that do not preserve
  // it get their picture list sorted.
  if (details && sourceMeta(row.source).sortDetailPictures)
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

async function fetchGroup(
  group: readonly string[],
  provider: ListingProvider,
  lang: string,
  signal?: AbortSignal,
  mockBase?: string,
): Promise<AdoptListing[]> {
  const paginates = providerPaginates(provider);
  const firstUrls = endpointRequestUrls(group, paginates, LIST_PAGE_SIZE, 1);
  const first = await fetchPage(firstUrls, provider, lang, mockBase, signal);
  const pages = [first];
  if (paginates) {
    for (const pageNum of missingPages(first.total)) {
      const urls = endpointRequestUrls(
        group,
        paginates,
        LIST_PAGE_SIZE,
        pageNum,
      );
      pages.push(await fetchPage(urls, provider, lang, mockBase, signal));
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

function mergeGroupRows(answers: ListAnswer<AdoptListing>[]): AdoptListing[] {
  const seen = new Set<number>();
  const rows: AdoptListing[] = [];
  for (const answer of answers) {
    for (const row of answer.rows) {
      if (!seen.has(row.adoptId)) {
        seen.add(row.adoptId);
        rows.push(row);
      }
    }
  }
  return rows;
}

// Each endpoint group is a peer list: they are fetched together and merged by id. A group that
// fails leaves the other groups on screen with a half answer, and only when no group answered does
// the load fail. A listing that appears in more than one group keeps the first group's row, so
// the studio's main list wins over its debut list when they overlap.
export async function fetchAllListings(
  attempts = ATTEMPTS_PER_LIST,
  signal?: AbortSignal,
  lang = apiLanguage(),
  provider: ListingProvider = LISTING_PROVIDER,
): Promise<ListAnswer<AdoptListing>> {
  const groups = listingEndpointGroups(provider);
  const answers = await Promise.all(
    groups.map((group) =>
      listAnswer(
        () =>
          withRetry(
            attempts,
            (s) => fetchGroup(group.urls, provider, lang, s, group.mock),
            signal,
          ),
        (e) =>
          console.warn(
            "[api] a listing endpoint group failed; this load is half an answer",
            e,
          ),
      ),
    ),
  );
  if (answers.every((answer) => !answer.complete)) {
    throw new Error("no listing provider answered");
  }
  return {
    rows: mergeGroupRows(answers),
    complete: answers.every((answer) => answer.complete),
  };
}

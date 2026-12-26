// src/stores/listingsStore.ts - listings, loading state, and the load itself.
import { apiLanguage, requestedLocale, tr } from "../i18n";
import { batch, createSignal } from "solid-js";
import type { AdoptListing, ListingSource } from "../model/types";
import {
  cacheHasSource,
  cacheMatches,
  mergeListings,
  readCache,
  type Cache,
} from "../data/listingCache";
import { fetchAllListings, type ListAnswer } from "../data/api";
import {
  providerForMode,
  providerHasLanguages,
  sourceForProvider,
} from "../data/listingProviders";
import { isSelfCommission } from "../model/domain";
import { rememberWords } from "../model/translatedText";
import { cleanStaleWishlist } from "./wishlistStore";
import { notifyListingChanges } from "./notificationStore";
import { rebellionMode } from "./displayStore";

export const [listings, setListings] = createSignal<AdoptListing[]>([]);

/**
 * Self-commission rows are hidden from `listings`, but their detail pages still need them.
 * Only these rows are kept in a map by id, so the main list stays filtered without keeping
 * another full copy of the shelf.
 */
const [selfCommissionRows, setSelfCommissionRows] = createSignal<
  Map<number, AdoptListing>
>(new Map());

const selfCommissionMap = (rows: AdoptListing[]): Map<number, AdoptListing> => {
  const map = new Map<number, AdoptListing>();
  for (const row of rows) {
    if (isSelfCommission(row)) map.set(row.adoptId, row);
  }
  return map;
};

/** One listing by id: the page rows first, then the self-commission rows kept out of them. */
export function listingById(id: number): AdoptListing | undefined {
  return (
    listings().find((l) => l.adoptId === id) ?? selfCommissionRows().get(id)
  );
}

/** A load that did not finish: the two lines the dialog opens with. */
export interface LoadError {
  title: string;
  line: string;
}

export const [loadError, setLoadError] = createSignal<LoadError | null>(null);

/** Whether the page has anything to draw. A warm cache answers this before any request runs, and
 *  a failed request can still leave rows up, so it is not a phase of the request. */
export const [dataReady, setDataReady] = createSignal(false);

/** What the page owes a request. One value, so a load cannot be in flight and given up on at the
 *  same time. `failed` is the refresh button's reason, and starting a load retires it. */
const [request, setRequest] = createSignal<"idle" | "running" | "failed">(
  "idle",
);
export const isLoading = () => request() === "running";
export const fetchFailed = () => request() === "failed";

// One message for any list that did not come back. Which list failed does not change what the
// reader does next.
const listFailed = (): LoadError => ({
  title: tr("error.loadTitle"),
  line: tr("error.loadLine"),
});

/**
 * The rows the page is drawn from. Self-commission pieces are dropped here, where rows enter the
 * store, so no list, chart, count or bar needs a rule for them. The API answer, the cache and the
 * stale-id cleanup still see those rows.
 */
const pageRows = (rows: AdoptListing[]): AdoptListing[] =>
  rows.filter((l) => !isSelfCommission(l));

/**
 * The load the page waits on; only it may write the screen. Both languages are held here because
 * the reader can pick another one while the answer is on its way.
 */
interface Load {
  apiLang: string;
  controller: AbortController;
  /** False once a newer load has taken the screen. */
  current(): boolean;
}

let active: Load | null = null;
/** The studio whose rows are on screen now, so a source switch never merges the old rows into the
 *  new answer. */
let screenSource: ListingSource | null = null;

/** Take the screen from whatever load held it, and call that one off: an answer that arrives
 *  afterwards belongs to a question nobody is asking. */
function beginLoad(): Load {
  active?.controller.abort();
  const load: Load = {
    apiLang: apiLanguage(),
    controller: new AbortController(),
    current: () => active === load,
  };
  active = load;
  return load;
}

/** The saved rows go up first: an IndexedDB read is quick, and a page that waits on the network
 *  shows a blank. For a provider that answers in languages, a cache kept in another language holds
 *  the wrong words and never paints; the fetch still merges into the rows it left on screen. */
function showCache(
  cache: Cache | null,
  apiLang: string,
  source: ListingSource,
  requireLang: boolean,
): void {
  if (!cacheMatches(cache, apiLang, source, requireLang)) return;
  setListings(pageRows(cache.rows));
  setSelfCommissionRows(selfCommissionMap(cache.rows));
  setDataReady(true);
}

/** The dialog's lines, and what to leave under them. Rows from the last successful request are
 *  still on screen, so this request was a refresh. On a cold start the saved rows go up when they
 *  match this load's studio and language requirement; a cache that cannot paint leaves the error
 *  line instead. Rows left without an answer keep the names in the language before it, which is
 *  what `wordsPending` holds placeholders for. */
async function showFailure(
  e: unknown,
  source: ListingSource,
  apiLang: string,
  requireLang: boolean,
): Promise<void> {
  console.error("[api] fetch failed after retries", e);
  setRequest("failed");
  if (listings().length > 0) {
    setLoadError(listFailed());
    setDataReady(true);
    return;
  }
  const fallback = await readCache();
  if (
    cacheMatches(fallback, apiLang, source, requireLang) &&
    fallback.rows.length > 0
  ) {
    setListings(pageRows(fallback.rows));
    setSelfCommissionRows(selfCommissionMap(fallback.rows));
    setDataReady(true);
  } else {
    setLoadError(listFailed());
  }
}

/** The rows a new answer merges into: the cards the reader is looking at, words aside, or the
 *  saved rows when the screen is cold. */
const rowsToMerge = (
  onScreen: AdoptListing[],
  cached: Cache | null,
  source: ListingSource,
): AdoptListing[] =>
  onScreen.length > 0
    ? onScreen
    : cacheHasSource(cached, source)
      ? cached.rows
      : [];

async function applyAnswer(
  load: Load,
  answer: ListAnswer<AdoptListing>,
  cached: Cache | null,
  source: ListingSource,
  sourceChanged: boolean,
): Promise<void> {
  const oldRows = rowsToMerge(listings(), cached, source);
  // For a provider that answers in languages, a wrong-language cache never paints, and its
  // identical rows then read as "no change": the cold screen takes the answer anyway, and the
  // saved copy learns this load's language.
  const coldScreen = listings().length === 0;
  const { updated, changed } = await mergeListings(
    oldRows,
    answer.rows,
    load.apiLang,
    load.current,
    { complete: answer.complete, coldScreen, source },
  );
  if (!load.current()) return;
  // The words and the rows land in the same turn, which is the moment a name stops waiting.
  batch(() => {
    if (changed || coldScreen) {
      rememberWords(answer.rows, requestedLocale());
      setListings(pageRows(updated));
      setSelfCommissionRows(selfCommissionMap(updated));
      // The notification diff. On a first visit oldRows is empty, so nothing is announced, and
      // that doubles as the "have we visited before" check: no extra flag is needed.
      notifyListingChanges(pageRows(oldRows), pageRows(updated));
    }
    setDataReady(true);
  });
  // Hearts are pruned only by a full answer. A half answer shows the dialog instead, and the rows
  // it left out stay starred. A source switch leaves the saved hearts alone: they belong to the
  // shelf the reader was on, not to the new studio's ids.
  if (answer.complete) {
    if (!sourceChanged)
      cleanStaleWishlist(new Set(updated.map((l) => l.adoptId)));
  } else setLoadError(listFailed());
  setRequest("idle");
}

export async function loadData(): Promise<void> {
  const load = beginLoad();
  const provider = providerForMode(rebellionMode());
  const source: ListingSource = sourceForProvider(provider);
  const requireLang = providerHasLanguages(provider);
  const sourceChanged = screenSource !== source;
  if (sourceChanged) {
    screenSource = source;
    setListings([]);
    setSelfCommissionRows(new Map());
    setDataReady(false);
  }

  const cache = await readCache();
  if (!load.current()) return;
  showCache(cache, load.apiLang, source, requireLang);

  setRequest("running");
  setLoadError(null);

  let answer: ListAnswer<AdoptListing>;
  try {
    answer = await fetchAllListings(
      undefined,
      load.controller.signal,
      load.apiLang,
      provider,
    );
  } catch (e) {
    // A load a newer one replaced, or a request this one cancelled, is not a fetch failure.
    if (!load.current()) return;
    await showFailure(e, source, load.apiLang, requireLang);
    return;
  }

  if (!load.current()) return;
  await applyAnswer(load, answer, cache, source, sourceChanged);
}

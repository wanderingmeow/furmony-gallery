// src/model/filter.ts - what the grid shows: pure filtering and sorting over a list of rows,
// plus the vocabulary that goes with it (tabs, sort modes, labels). No reactivity, no I/O.
import type { AdoptListing } from "./types";
import { tr } from "../i18n";
import { listingDescription, listingName } from "./translatedText";
import type { SocialSearchEntry } from "../data/socials";
import type { Debut } from "../data/debuts";
import {
  colorNames,
  countedRaceName,
  displayPrice,
  formatPrice,
  isUnavailable,
  listingIdLabel,
  listingSearchIdPrefixes,
  publishDate,
  shelfStatusLabel,
  type ShelfMode,
} from "./domain";
import { keepsByPrice, type PriceRange } from "./priceRange";

export type SortMode = "timeDesc" | "timeAsc" | "priceAsc" | "priceDesc";
export type FilterTab = "all" | "unlocked" | "locked" | "wishlist";

export const FILTER_TABS: FilterTab[] = [
  "all",
  "unlocked",
  "locked",
  "wishlist",
];
export const SORT_MODES: SortMode[] = [
  "timeDesc",
  "timeAsc",
  "priceAsc",
  "priceDesc",
];

/** Which way the arrow on a sort button points. */
export const SORT_UP: Record<SortMode, boolean> = {
  priceAsc: true,
  priceDesc: false,
  timeAsc: true,
  timeDesc: false,
};

/** The order an address asks for. A name the page does not have, or none at all, leaves the choice
 *  as the reader left it: a mistyped link is a plain visit, not a list in the wrong order.
 */
export function sortFromQuery(raw: string | null): SortMode | null {
  return SORT_MODES.includes(raw as SortMode) ? (raw as SortMode) : null;
}

const SORT_MODE_KEY = {
  priceAsc: "sort.priceAsc",
  priceDesc: "sort.priceDesc",
  timeAsc: "sort.timeAsc",
  timeDesc: "sort.timeDesc",
} as const;

/** What an order is called, in the language on screen. */
export const sortModeLabel = (mode: SortMode): string =>
  tr(SORT_MODE_KEY[mode]);

/** A search answer is ranked by the service, and none of our own sorts applies to it. */
export const relevanceLabel = (): string => tr("sort.similarity");

/** What the preview at the right edge reads out about a row: the price in a price order, the
 *  posting day otherwise, and the listing's own number when no day is readable.
 *
 *  An order by relevance has no such value, so `ranked` gives an empty string. */
export function orderLabel(a: {
  item: AdoptListing | undefined;
  day: string;
  ranked: boolean;
  sort: SortMode;
}): string {
  if (a.ranked || !a.item) return "";
  if (a.sort === "priceAsc" || a.sort === "priceDesc")
    return formatPrice(displayPrice(a.item));
  return a.day || listingIdLabel(a.item);
}

const TAB_KEY = {
  all: "tab.all",
  unlocked: "tab.unlocked",
  locked: "tab.locked",
  wishlist: "tab.wish",
} as const;

export const tabLabel = (
  tab: FilterTab,
  shelf: ShelfMode = "furmony",
): string => {
  if (tab === "unlocked")
    return shelfStatusLabel(shelf, "available", "tab.unlocked");
  if (tab === "locked") return shelfStatusLabel(shelf, "adopted", "tab.locked");
  return tr(TAB_KEY[tab]);
};

export interface ComputeOptions {
  rows: AdoptListing[];
  tab: FilterTab;
  sort: SortMode;
  colors: Set<string>;
  races: Set<string>;
  query: string;
  wishlist: Map<number, number>;
  // owner/account search text, keyed by adoptId
  socials?: Map<number, SocialSearchEntry>;
  // The price band: the two ends in yuan, both inside. A listing with no price sits outside every
  // band.
  priceRange?: PriceRange | null;
  // Keep the listings whose owner has an account we can link to. Only a few dozen listings have one,
  // so this list is short by design, and the panel says so.
  socialOnly?: boolean;
  // Keep the listings the build found a debut album for. The albums live in a same-origin file, so
  // a listing without one is either an album nobody posted or a build that read nothing: the panel
  // names the count it found.
  debutOnly?: boolean;
  // The debuts by listing id, from `debutsStore`. A listing that has only the clip stays out of this
  // filter: the switch is named for the photos, and the clip is offered in the gallery either way.
  debuts?: Map<number, Debut>;
  // Keep only these adoptIds. The semantic group reuses every other filter and brings its own text
  // match, because the shelf's descriptions often leave out what the piece looks like.
  only?: Set<number>;
  // drop these adoptIds, so the semantic group does not repeat the exact matches
  skip?: Set<number>;
  // the caller already ordered the rows: a semantic result list IS its own order, and
  // re-sorting it by price would quietly undo the ranking the reader asked for
  keepOrder?: boolean;
}

const by =
  (key: (l: AdoptListing) => number) => (a: AdoptListing, b: AdoptListing) =>
    key(a) - key(b);

const PRICE_SORTS: Record<
  "priceAsc" | "priceDesc",
  (a: AdoptListing, b: AdoptListing) => number
> = {
  priceAsc: by(displayPrice),
  priceDesc: by((l) => -displayPrice(l)),
};

function knownTimeRanks(byId: AdoptListing[]): Map<number, number> {
  const known = new Map<number, number>();
  for (const l of byId) {
    const d = publishDate(l);
    if (d) known.set(l.adoptId, d.getTime());
  }
  return known;
}

function nearestTimeRank(
  byId: AdoptListing[],
  known: Map<number, number>,
  index: number,
): number | undefined {
  for (let j = index - 1; j >= 0; j--) {
    const v = known.get(byId[j].adoptId);
    if (v !== undefined) return v;
  }
  for (let j = index + 1; j < byId.length; j++) {
    const v = known.get(byId[j].adoptId);
    if (v !== undefined) return v;
  }
  return undefined;
}

/** A timestamp for each row's posting day. A row with no readable createTime takes the timestamp of
 *  the closest row by adoptId that has one, so an undated row keeps the place its neighbours hold.
 *  When no row carries a date at all, the id stands in for the time. */
function timeRanks(rows: AdoptListing[]): Map<number, number> {
  const byId = rows.slice().sort((a, b) => a.adoptId - b.adoptId);
  const known = knownTimeRanks(byId);
  if (known.size === 0) {
    const out = new Map<number, number>();
    for (const l of byId) out.set(l.adoptId, l.adoptId);
    return out;
  }
  const out = new Map<number, number>();
  for (let i = 0; i < byId.length; i++) {
    const l = byId[i];
    const own = known.get(l.adoptId);
    if (own !== undefined) {
      out.set(l.adoptId, own);
      continue;
    }
    out.set(l.adoptId, nearestTimeRank(byId, known, i) ?? l.adoptId);
  }
  return out;
}

function rankOf(ranks: Map<number, number>, id: number): number {
  return ranks.get(id) ?? id;
}

function compareTime(
  a: AdoptListing,
  b: AdoptListing,
  ranks: Map<number, number>,
  dir: number,
): number {
  const ra = rankOf(ranks, a.adoptId);
  const rb = rankOf(ranks, b.adoptId);
  if (ra !== rb) return (ra - rb) * dir;
  return (a.adoptId - b.adoptId) * dir;
}

function sortResult(
  rows: AdoptListing[],
  result: AdoptListing[],
  sort: SortMode,
): void {
  if (sort === "priceAsc" || sort === "priceDesc") {
    result.sort(PRICE_SORTS[sort]);
    return;
  }
  const ranks = timeRanks(rows);
  const dir = sort === "timeAsc" ? 1 : -1;
  result.sort((a, b) => compareTime(a, b, ranks, dir));
}

/** The text match. Digits open two extra doors - a partial 编号 and a partial handle - because
 *  those are what people type from memory, and both are matched as prefixes, not substrings. On
 *  Starfire the 编号 is the FID, not the internal shop row id. */
function matchesQuery(query: string, socials?: Map<number, SocialSearchEntry>) {
  const trimmed = query.trim();
  const q = trimmed.toLowerCase();
  const idQuery = trimmed.replace(/^#/, "");
  const digits = /^\d+$/.test(idQuery);
  const socialText = (l: AdoptListing) => {
    const s = socials?.get(l.adoptId);
    return s ? `${s.ownerName} ${s.searchables.join(" ")}`.toLowerCase() : "";
  };
  const fidText = (l: AdoptListing) => {
    const fid = l.fid;
    if (typeof fid !== "string") return "";
    const lower = fid.toLowerCase();
    const normalized = lower.replace(/^([a-z]+)\.0*(\d+)/, "$1.$2");
    return normalized === lower ? lower : `${lower} ${normalized}`;
  };
  const uidPrefix = (l: AdoptListing) => {
    const s = socials?.get(l.adoptId);
    return !!s && s.uidPrefixes.some((u) => u.toLowerCase().startsWith(q));
  };
  const idPrefix = (l: AdoptListing) =>
    listingSearchIdPrefixes(l).some((prefix) => prefix.startsWith(idQuery));
  return (l: AdoptListing) =>
    (listingName(l)?.toLowerCase().includes(q) ?? false) ||
    (listingDescription(l)?.toLowerCase().includes(q) ?? false) ||
    socialText(l).includes(q) ||
    (!digits && fidText(l).includes(q)) ||
    (digits && (idPrefix(l) || uidPrefix(l)));
}

export function compute(o: ComputeOptions): AdoptListing[] {
  const {
    rows,
    tab,
    sort,
    colors,
    races,
    query,
    wishlist,
    socials,
    socialOnly,
    debutOnly,
    debuts,
    priceRange,
    only,
    skip,
    keepOrder,
  } = o;
  // A copy: the sort below runs in place, and `rows` is the store's own array.
  let result = rows.slice();

  // Both set filters run first: they are the cheapest test and everything after them works on
  // the smaller list. They apply to every tab, the wishlist early-return included.
  if (only) result = result.filter((l) => only.has(l.adoptId));
  if (skip && skip.size > 0)
    result = result.filter((l) => !skip.has(l.adoptId));
  if (socialOnly) result = result.filter((l) => hasSocial(l.adoptId, socials));
  if (debutOnly)
    result = result.filter(
      (l) => (debuts?.get(l.adoptId)?.pictures.length ?? 0) > 0,
    );
  if (priceRange) result = result.filter((l) => keepsByPrice(l, priceRange));

  if (colors.size > 0)
    result = result.filter((l) => colorNames(l).some((c) => colors.has(c)));
  if (races.size > 0)
    result = result.filter((l) => races.has(countedRaceName(l)));

  switch (tab) {
    case "unlocked":
      result = result.filter((l) => !isUnavailable(l));
      break;
    case "locked":
      result = result.filter(isUnavailable);
      break;
    case "wishlist":
      // The 收藏 tab keeps the order it was added in whatever `keepOrder` says: that order is
      // what the tab is, not a sort the reader can switch off.
      return result
        .filter((l) => wishlist.has(l.adoptId))
        .sort(by((l) => -(wishlist.get(l.adoptId) ?? 0)));
    case "all":
      break;
  }

  if (!keepOrder) sortResult(rows, result, sort);
  if (query) result = result.filter(matchesQuery(query, socials));
  return result;
}

/** Whether the owner of this listing has an account we can link to. An entry with zero
 *  processable platforms counts as having none: 主人 would show a name with nothing to open. */
export function hasSocial(
  id: number,
  socials?: Map<number, SocialSearchEntry>,
): boolean {
  return socials?.get(id)?.hasSocial === true;
}

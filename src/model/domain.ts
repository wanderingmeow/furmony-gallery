// src/model/domain.ts — pure domain derivations for an AdoptListing.
//
// Named after the domain (race/color/painter/price/date/lock), not a generic "utils".
// Only depends on the image-URL service (image.ts); it never touches the listings cache
// or network layer, so domain logic stays off infrastructure.
import type { AdoptListing } from "./types";
import { sourceMeta } from "./listingSources";
import { mapStarfireSpecies } from "./starfireSpecies";
import { stableImageUrl } from "../data/image/urlMap";
import { tr } from "../i18n";
import { listingPainterName } from "./translatedText";
import {
  colorLabel,
  mysteryRaceLabel,
  MYSTERY_RACE_NAME,
  raceLabel,
} from "../i18n/glossary";

// Static race-name dictionary (mirrors Swift raceNamesMap)
export const RACE_NAMES: Record<number, string> = {
  1: "狼",
  2: "龙",
  3: "羊",
  4: "虎",
  5: "狗",
  6: "熊",
  7: "犬",
  8: "猫",
  10: "狐狸",
  12: "神兽",
  13: "兵器",
  14: "鱼",
  15: "昆虫",
  16: "豹",
  17: "植物",
  18: "蛇",
  19: "神话",
  20: "鸟",
  21: "兔",
  22: "龙犬",
  23: "蝙蝠",
  24: "狮",
  25: "东方龙",
  26: "神秘生物",
  27: "神",
  28: "鹿",
};

/** The species a listing belongs to, decided by its `raceId`. The name the API joins in answers only
 *  for an id we do not have: it still reads 神秘生物 for rows filed under 犬, 猫, 兔, 神兽 or 神. */
export function raceName(listing: AdoptListing): string | undefined {
  const fromId =
    listing.raceId == null ? undefined : RACE_NAMES[listing.raceId];
  return fromId ?? listing.harmonyRace?.raceName;
}

export function colorNames(listing: AdoptListing): string[] {
  return (
    listing.harmonyAdoptColorVos
      ?.map((c) => c.harmonyColor?.colorName)
      .filter((n): n is string => !!n) ?? []
  );
}

// The two functions above hand back the name the API wrote, in Chinese, and that name is a key:
// a saved filter holds it, the color dots and species icons are looked up by it, and the related
// rows are matched on it. A change of language happens on the way to the screen, through these.
export const raceDisplay = (listing: AdoptListing): string | undefined => {
  const name = raceName(listing);
  return name === undefined ? undefined : raceLabel(listing.raceId, name);
};

/** A listing that came with no species is counted as 神秘生物: the chart bars and the 物种 filter
 *  both hand it to that species, which is why a bar and a pick cover the same listings. Its own card
 *  shows no tag, so those two read `raceName` and `raceDisplay` instead. */
// The species a filter and a stats bar read: Starfire's official tag is folded into a Furmony
// category, while the card still prints the official tag through raceDisplay.
const RACE_ID_BY_NAME: Record<string, number> = Object.fromEntries(
  Object.entries(RACE_NAMES).map(([id, name]) => [name, Number(id)]),
);
const countingRaceName = (listing: AdoptListing): string | undefined =>
  sourceMeta(listing.source).foldSpecies
    ? listing.harmonyRace?.raceName
      ? mapStarfireSpecies(listing.harmonyRace.raceName)
      : undefined
    : raceName(listing);

export const countedRaceName = (listing: AdoptListing): string =>
  countingRaceName(listing) ?? MYSTERY_RACE_NAME;
export const countedRaceDisplay = (listing: AdoptListing): string => {
  const name = countingRaceName(listing);
  if (name === undefined) return mysteryRaceLabel();
  if (sourceMeta(listing.source).foldSpecies)
    return raceLabel(RACE_ID_BY_NAME[name], name);
  return raceDisplay(listing) ?? mysteryRaceLabel();
};

export const colorDisplay = colorLabel;

export function painterName(listing: AdoptListing): string | undefined {
  return listingPainterName(listing);
}

export function painterAvatar(listing: AdoptListing): string | undefined {
  // Furmony's studio host is unreachable, so its avatar picture would fail to load; Starfire
  // rows carry a reachable avatar. A listing with no source is treated as Furmony.
  if (!sourceMeta(listing.source).showPainterAvatar) return undefined;
  const url = listing.harmonyPainterVo?.avatarPhoto;
  return url ? stableImageUrl(url) : undefined;
}

/** Format a display id from an optional Starfire FID and a numeric listing id: the FID digits
 *  without leading zeros, or `#id` when there is no FID. */
export function listingIdFromFid(
  fid: string | undefined,
  adoptId: number,
): string {
  const digits = typeof fid === "string" ? fid.match(/\d+/)?.[0] : undefined;
  return digits ? `#${Number(digits)}` : `#${adoptId}`;
}

/** The label a card or detail prints where the listing's id sits. */
export function listingIdLabel(listing: AdoptListing): string {
  return listingIdFromFid(listing.fid, listing.adoptId);
}

/** The prefixes a reader's digit-only id search compares against. Furmony searches its adoptId;
 *  Starfire searches the FID digits, with and without leading zeros. */
export function listingSearchIdPrefixes(listing: AdoptListing): string[] {
  if (!sourceMeta(listing.source).searchIdFromFid)
    return [String(listing.adoptId)];
  const normalized = listingIdFromFid(listing.fid, listing.adoptId).slice(1);
  const raw =
    typeof listing.fid === "string" ? listing.fid.match(/\d+/)?.[0] : undefined;
  return raw && raw !== normalized ? [normalized, raw] : [normalized];
}

export function displayPrice(listing: AdoptListing): number {
  return listing.nonrecurringExpense ?? 0;
}

export function isAdopted(listing: AdoptListing): boolean {
  return listing.status === 1;
}

/** The one word the 状态 row shows. On Furmony, the studio posts the album of the debut day itself,
 *  and it posts it once the piece is sold, so a listing with an album is sold: `status` and
 *  `isLock` both lag behind. Starfire's adoption is its status alone; factory photos do not imply
 *  adoption. Display only - the tab counts and the notification rules keep reading `isAdopted`
 *  and `isLocked`. */
export function shownStatus(
  listing: AdoptListing,
  hasDebut: boolean,
): "open" | "locking" | "locked" | "adopted" {
  const adopted =
    isAdopted(listing) ||
    (!sourceMeta(listing.source).unavailableByAdopted && hasDebut);
  if (adopted) return "adopted";
  if (isCommittedLock(listing)) return "locked";
  if (isLocked(listing)) return "locking";
  return "open";
}

/** Not available for purchase: either a hold or a paid lock. `isLock` is optional on the wire,
 *  so a missing flag means no lock. */
export function isLocked(listing: AdoptListing): boolean {
  return (listing.isLock ?? 0) > 0;
}

function unavailableKind(listing: AdoptListing): "lock" | "adoption" {
  return sourceMeta(listing.source).unavailableByAdopted ? "adoption" : "lock";
}

/** The one unavailable-for-adoption predicate a tab, a count, a stats filter and a card lock
 *  read: Furmony's hold or paid lock, and Starfire's adopted state. */
export function isUnavailable(listing: AdoptListing): boolean {
  return unavailableKind(listing) === "adoption"
    ? isAdopted(listing)
    : isLocked(listing);
}

export type UnavailableStatus =
  | { readonly kind: "lock"; readonly value: boolean }
  | { readonly kind: "adoption"; readonly value: boolean };

/** What a notification reports when availability changes: Furmony's paid lock or Starfire's
 *  adopted state. Furmony holds are not notification-worthy, so the lock value reads
 *  `isCommittedLock`, not `isLocked`. */
export function unavailableStatus(listing: AdoptListing): UnavailableStatus {
  return unavailableKind(listing) === "adoption"
    ? { kind: "adoption", value: isAdopted(listing) }
    : { kind: "lock", value: isCommittedLock(listing) };
}

/** The two shelves the UI labels differently. */
export type ShelfMode = "furmony" | "rebellion";

export function shelfMode(rebellion: boolean): ShelfMode {
  return rebellion ? "rebellion" : "furmony";
}

/** The adoption status word the rebellion tabs and stats filters share. */
export function adoptionStatusLabel(status: "available" | "adopted"): string {
  return tr(status === "available" ? "tab.available" : "tab.adopted");
}

/** The shelf-aware word for a lock/adoption filter: rebellion uses the adoption words, and the
 *  Furmony shelf uses the caller's tab or detail key. */
export function shelfStatusLabel(
  shelf: ShelfMode,
  status: "available" | "adopted",
  furmonyKey:
    "tab.unlocked" | "tab.locked" | "detail.unlocked" | "detail.locked",
): string {
  return shelf === "rebellion" ? adoptionStatusLabel(status) : tr(furmonyKey);
}

/** The deposit was paid, so the lock is real. A hold (1) lasts 10 minutes and most of them end
 *  without payment, so it is not worth a notification. The notification rule uses this flag, and
 *  the server's push rule matches it. */
export function isCommittedLock(listing: AdoptListing): boolean {
  return listing.isLock === 2;
}

// Static cached Date parsing (createTime "yyyy-MM-dd HH:mm:ss")
let cachedDateParse: ((s: string) => Date | null) | null = null;
function getDateParser(): (s: string) => Date | null {
  if (cachedDateParse) return cachedDateParse;
  // Manual parse avoids Date constructor locale ambiguity; also handles missing seconds
  cachedDateParse = (s) => {
    const m = s.match(/(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})(?::(\d{2}))?/);
    if (!m) return null;
    const [, y, mo, d, h, mi, se] = m;
    const dt = new Date(
      Number(y),
      Number(mo) - 1,
      Number(d),
      Number(h),
      Number(mi),
      se ? Number(se) : 0,
    );
    return dt.getTime() ? dt : null;
  };
  return cachedDateParse;
}

export function publishDate(listing: AdoptListing): Date | null {
  if (!listing.createTime) return null;
  return getDateParser()(listing.createTime);
}

/** The day that the listing went up, as "2025-03-21". An empty string when its createTime is
 *  missing or unreadable. */
export function publishDay(listing: AdoptListing): string {
  const d = publishDate(listing);
  if (!d) return "";
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** The day to show for the listing at `index`. When that row has no readable `createTime`, the day
 *  comes from the closest row before it that has one, or from the closest row after it when none
 *  is earlier. The order passed in is part of the answer: under another sort, the same row takes
 *  its day from another row. An index outside the list gives an empty string.
 *
 *  Each call scans outward from `index` until it finds a day, so calling it for every row is
 *  quadratic in the length of the list. */
export function publishDayAt(listings: AdoptListing[], index: number): string {
  const item = listings[index];
  if (!item) return "";
  const own = publishDay(item);
  if (own) return own;
  for (let i = index - 1; i >= 0; i--) {
    const day = publishDay(listings[i]);
    if (day) return day;
  }
  for (let i = index + 1; i < listings.length; i++) {
    const day = publishDay(listings[i]);
    if (day) return day;
  }
  return "";
}

export function detailImages(listing: AdoptListing): string[] {
  const fromDetails =
    listing.harmonyAdoptDetails
      ?.map((d) => d.detailPicture)
      .filter((s): s is string => !!s && s.length > 0)
      .map((s) => stableImageUrl(s)!) ?? [];
  if (fromDetails.length === 0 && listing.adoptPicture)
    return [stableImageUrl(listing.adoptPicture)!];
  return fromDetails;
}

export const MISSING_PRICE = "?";

/** Furmony leaves the price at 0 when a listing has none, and sorting uses 0 too, which puts such
 *  a listing at the cheap end. The shape of a sum of money belongs to the language on screen:
 *  ¥40500, 40500元, ¥40,500.
 */
export function formatPrice(n: number): string {
  return n > 0 ? tr("money.amount", Math.round(n)) : MISSING_PRICE;
}

export function formatDiscount(listing: AdoptListing): number {
  const all = listing.allcost ?? 0;
  const non = listing.nonrecurringExpense ?? 0;
  if (all > 0 && non > 0 && all !== non) {
    const d = (non / all) * 10;
    if (d > 0 && d < 10) return d;
  }
  return 0;
}

// The shelf translates painter names when a request asks in another language, so the words
// 「自设委托」 only arrive that way in Chinese. The painter id behind them is 1 on every row of
// the shelf, and ids stay put across the whole saved copy.
export function isSelfCommission(listing: AdoptListing): boolean {
  return listing.harmonyPainterVo?.painterid === SELF_COMMISSION_PAINTER_ID;
}

export const SELF_COMMISSION_PAINTER_ID = 1;

// ---- price display modes ---------------------------------------------------
// The bottom-right FAB sets this; the cards and the detail sheet read it.
//   once        one payment: the price, the 12-period total struck through, a badge
//   installment 12 periods: the deposit, then the monthly amount
//   hidden      no number anywhere
//
// How Furmony takes payment:
//   allcost              total across 12 periods
//   nonrecurringExpense  the price for one payment, lower than allcost, so the page
//                        shows it as a discount
//   earnest              deposit paid first; the rest spreads over 12 months
export const PRICE_MODES = ["once", "installment", "hidden"] as const;
export type PriceMode = (typeof PRICE_MODES)[number];

/** The name of a price display mode, in the language on screen. */
const PRICE_MODE_KEY = {
  once: "price.once",
  installment: "price.installment",
  hidden: "price.hidden",
} as const;

export const priceModeLabel = (mode: PriceMode): string =>
  tr(PRICE_MODE_KEY[mode]);

export const INSTALLMENTS = 12;

/** The total across 12 periods. Without an allcost, it falls back to the pay-once
 *  price, so no discount exists. */
export function installmentTotal(listing: AdoptListing): number {
  const all = listing.allcost ?? 0;
  return all > 0 ? all : displayPrice(listing);
}

/**
 * The monthly amount: (installment total − deposit) / 12, rounded up, so the page
 * never shows a figure below the real one. null when the deposit already covers the
 * total; the caller then draws nothing.
 */
export function monthlyPayment(listing: AdoptListing): number | null {
  const rest = installmentTotal(listing) - (listing.earnest ?? 0);
  return rest > 0 ? Math.ceil(rest / INSTALLMENTS) : null;
}

// What we draw in a price slot. Components only lay this out.
//
// Two types, because the two modes share almost no fields: one payment has a price, a
// discount, and an original price; 12 periods have a deposit, a monthly amount, and a
// total. In one big type, a component read `down === null` as "not installment mode".

/** The one number on a waterfall card. A null label means no word before the number. */
export interface CardPrice {
  label: string | null;
  value: number;
}

/** One payment, settled at the discounted price. */
export interface OncePrice {
  mode: "once";
  /** the price; 0 means the listing has none */
  main: number;
  /** the 12-period total, struck through next to the price; only set when discount > 0 */
  secondary: number | null;
  /** the discount badge; 0 means no badge */
  discount: number;
  card: CardPrice;
}

/** 12 periods: a deposit plus a monthly amount. */
export interface InstallmentPrice {
  mode: "installment";
  /** the deposit. null means the listing has no deposit, which is not the same as 0. */
  down: number | null;
  /** the monthly amount; null when it cannot be worked out */
  main: number | null;
  /** "月供", the word before main; null with main */
  mainLabel: string | null;
  /** "×12期", the word after main; null with main */
  note: string | null;
  /** the total; null with main, because a total with no monthly amount is wrong */
  total: number | null;
  /** the deposit, or the monthly amount when there is no deposit; an unlabeled 0 when the
   *  listing has no price */
  card: CardPrice;
}

export type PriceParts = OncePrice | InstallmentPrice;

/** null when the mode hides prices. */
export function priceParts(
  listing: AdoptListing,
  mode: PriceMode,
): PriceParts | null {
  if (mode === "hidden") return null;
  if (mode === "installment") {
    const earnest = listing.earnest ?? 0;
    const down = earnest > 0 ? earnest : null;
    const per = monthlyPayment(listing);
    // A listing with no price has neither a deposit nor a monthly amount. The card shows a
    // price slot either way, so this one holds an unlabeled 0.
    const card: CardPrice =
      down !== null
        ? { label: tr("card.downPayment"), value: down }
        : per !== null
          ? { label: tr("card.monthly"), value: per }
          : { label: null, value: 0 };
    return {
      mode,
      down,
      main: per,
      mainLabel: per === null ? null : tr("info.monthly"),
      note: per === null ? null : tr("info.periods", INSTALLMENTS),
      total: per === null ? null : installmentTotal(listing),
      card,
    };
  }
  const once = displayPrice(listing);
  const discount = formatDiscount(listing);
  const all = listing.allcost ?? 0;

  return {
    mode: "once",
    main: once,
    // secondary means "the original price", so it shares the discount's condition. Two
    // listings cost more in one payment than in 12 periods (#578: 21000 / 19680, #2832:
    // 36300 / 33800). Under `allcost > 0` they drew a number below the price with no
    // strike-through and no badge.
    secondary: discount > 0 ? all : null,
    discount,
    card: { label: null, value: once },
  };
}

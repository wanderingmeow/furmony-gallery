// src/model/listingSources.ts — what each studio's shelf means outside the wire layer.
//
// A listing's `source` decides how its row is read: which id it shows, whether it is unavailable
// through a lock or adoption, whether its pictures are sorted, and where its detail page lives.
// Keeping those facts here means a new studio is added in one table instead of by chasing
// `source === "..."` checks through the model, cache, stores and components.
import type { ListingSource } from "./types";

export type OfficialLinkPolicy = "always" | "switch";

export interface ListingSourceMeta {
  readonly source: ListingSource;
  /** The localStorage key that keeps this studio's starred ids apart. */
  readonly wishlistKey: string;
  /** The studio page for a listing's detail id. */
  readonly detailUrl: (adoptId: number) => string;
  /** Whether the detail sheet always shows 前往官网, or only when the switch allows it. */
  readonly officialLink: OfficialLinkPolicy;
  /** Whether the official species tag folds into Furmony's counting categories. */
  readonly foldSpecies: boolean;
  /** Whether the artist avatar is reachable and should be painted. */
  readonly showPainterAvatar: boolean;
  /** Whether the API's detail picture list needs sorting for a stable order. */
  readonly sortDetailPictures: boolean;
  /** Whether unavailable means adopted (`status === 1`) rather than Furmony's lock. */
  readonly unavailableByAdopted: boolean;
  /** Whether a reader's id search matches the FID digits instead of the internal adoptId. */
  readonly searchIdFromFid: boolean;
}

export const SOURCE_FURMONY: ListingSource = "furmony";
export const SOURCE_STARFIRE: ListingSource = "starfire";
export const DEFAULT_SOURCE: ListingSource = SOURCE_FURMONY;

const FURMONY: ListingSourceMeta = {
  source: SOURCE_FURMONY,
  wishlistKey: "furmony_wishlist",
  detailUrl: (adoptId) =>
    `https://www.furmony.com/product/detail?id=${adoptId}&type=LYWT`,
  officialLink: "switch",
  foldSpecies: false,
  showPainterAvatar: false,
  sortDetailPictures: true,
  unavailableByAdopted: false,
  searchIdFromFid: false,
};

const STARFIRE: ListingSourceMeta = {
  source: SOURCE_STARFIRE,
  wishlistKey: "furmony_wishlist_starfire",
  detailUrl: (adoptId) => `https://fur-starfire.com/shop/detail?id=${adoptId}`,
  officialLink: "always",
  foldSpecies: true,
  showPainterAvatar: true,
  sortDetailPictures: false,
  unavailableByAdopted: true,
  searchIdFromFid: true,
};

export const SOURCE_META: Record<ListingSource, ListingSourceMeta> = {
  [SOURCE_FURMONY]: FURMONY,
  [SOURCE_STARFIRE]: STARFIRE,
};

export function isListingSource(value: unknown): value is ListingSource {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(SOURCE_META, value)
  );
}

/** A row with no source predates the source field and belongs to Furmony. */
export function sourceMeta(
  source: ListingSource | undefined,
): ListingSourceMeta {
  return isListingSource(source)
    ? SOURCE_META[source]
    : SOURCE_META[DEFAULT_SOURCE];
}

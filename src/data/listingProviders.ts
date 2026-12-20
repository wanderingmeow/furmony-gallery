// The listing providers. The official site is offline, so `fallback` is the provider used by
// default. There is no provider probe and no automatic switch between providers.
import type { AdoptListResponse } from "../model/types";

const OFFICIAL = "https://apo.furmony.com/adopt/HarmonyAdopt/entrustAdopt/list";
const OFFICIAL_SERIES =
  "https://apo.furmony.com/adopt/HarmonyAdopt/productSeries/list";
const REPO = "wanderingmeow/furmony-gallery";
const BRANCH = "static";

// The official API sends only 10 rows unless the request states its size.
export const LIST_PAGE_SIZE = 2000;

const MIRROR_HOSTS = [
  "testingcf.jsdelivr.net",
  "gcore.jsdelivr.net",
  "fastly.jsdelivr.net",
  "raw.githubusercontent.com",
] as const;

const mirrorBase = (host: string): string =>
  host === "raw.githubusercontent.com"
    ? `https://${host}/${REPO}/${BRANCH}/`
    : `https://${host}/gh/${REPO}@${BRANCH}/`;

const mirrorFile = (host: string, path: string): string =>
  `${mirrorBase(host)}${path}`;

export const LISTING_PROVIDERS = {
  official: {
    urls: [OFFICIAL],
    seriesUrls: [OFFICIAL_SERIES],
    paginates: true,
  },
  fallback: {
    urls: MIRROR_HOSTS.map((host) => mirrorFile(host, "listings.json")),
    seriesUrls: [],
    paginates: false,
  },
} as const;

export type ListingProvider = keyof typeof LISTING_PROVIDERS;
export type ListKind = "primary" | "series";

/** The provider selected by the application. Set this to `official` only after an explicit decision. */
export const LISTING_PROVIDER: ListingProvider = "fallback";

export function listingUrls(
  provider: ListingProvider = LISTING_PROVIDER,
): readonly string[] {
  return LISTING_PROVIDERS[provider].urls;
}

export function seriesUrls(
  provider: ListingProvider = LISTING_PROVIDER,
): readonly string[] {
  return LISTING_PROVIDERS[provider].seriesUrls;
}

export function providerPaginates(provider: ListingProvider): boolean {
  return LISTING_PROVIDERS[provider].paginates;
}

const pageUrl = (base: string, pageSize?: number, pageNum = 1): string => {
  const qs = new URLSearchParams({ pageNum: String(pageNum) });
  if (pageSize !== undefined) qs.set("pageSize", String(pageSize));
  return `${base}?${qs}`;
};

export function listingRequestUrls(
  provider: ListingProvider,
  kind: ListKind,
  pageSize?: number,
  pageNum = 1,
): readonly string[] {
  const baseUrls =
    kind === "primary" ? listingUrls(provider) : seriesUrls(provider);
  return providerPaginates(provider)
    ? baseUrls.map((url) => pageUrl(url, pageSize, pageNum))
    : baseUrls;
}

export function listingRequestInit(
  provider: ListingProvider,
  targetLanguage: string,
): RequestInit {
  // The fallback provider serves one static JSON file and does not use the official API header.
  if (provider !== "official") return {};
  return {
    referrerPolicy: "no-referrer",
    headers: { "Target-Language": targetLanguage },
  };
}

export function isListingResponse(value: unknown): value is AdoptListResponse {
  if (typeof value !== "object" || value === null) return false;
  const data = value as Partial<AdoptListResponse>;
  return (
    data.code === 200 &&
    typeof data.total === "number" &&
    Array.isArray(data.rows)
  );
}

/** A cover path the fallback provider writes without a host, such as `covers/55.webp`. */
export function isRelativeCover(raw: string): boolean {
  return raw.startsWith("covers/");
}

/** The fallback mirrors, in the order a failed cover rotates through them. */
export function coverCandidates(
  raw: string,
  provider: ListingProvider = LISTING_PROVIDER,
): readonly string[] {
  if (provider !== "fallback" || !isRelativeCover(raw)) return [raw];
  return MIRROR_HOSTS.map((host) => mirrorFile(host, raw));
}

/** The relative cover path carried by one of the fallback mirrors, or undefined. */
export function fallbackCoverPath(url: string): string | undefined {
  for (const host of MIRROR_HOSTS) {
    const base = mirrorBase(host);
    if (url.startsWith(base)) return url.slice(base.length);
  }
  return undefined;
}

/** The first fallback mirror for a relative cover, when the selected provider serves it. */
export function resolveCoverUrl(
  raw: string,
  provider: ListingProvider = LISTING_PROVIDER,
): string | undefined {
  if (provider !== "fallback" || !isRelativeCover(raw)) return undefined;
  return coverCandidates(raw, provider)[0];
}

/** The relative cover path a fallback mirror URL carries, or a relative cover path itself. */
export function coverPathForUrl(
  url: string,
  provider: ListingProvider = LISTING_PROVIDER,
): string | undefined {
  if (provider !== "fallback") return undefined;
  const path = fallbackCoverPath(url);
  if (path && isRelativeCover(path)) return path;
  if (isRelativeCover(url)) return url;
  return undefined;
}

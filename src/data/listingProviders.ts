// The listing providers. The official site is offline, so `fallback` is the provider used by
// default. There is no provider probe and no automatic switch between providers.
import type {
  AdoptListing,
  AdoptListResponse,
  ListingSource,
} from "../model/types";
import { mapStarfireListing } from "./starfire";
import { STARFIRE_SHOP_LIST_URL } from "./starfireApi";
import { API_PAGE_SIZE } from "./apiConfig";
import { SOURCE_FURMONY, SOURCE_STARFIRE } from "../model/listingSources";

const OFFICIAL = "https://apo.furmony.com/adopt/HarmonyAdopt/entrustAdopt/list";
const OFFICIAL_SERIES =
  "https://apo.furmony.com/adopt/HarmonyAdopt/productSeries/list";
const REPO = "wanderingmeow/furmony-gallery";
const BRANCH = "static";

// The official API sends only 10 rows unless the request states its size.
export const LIST_PAGE_SIZE = API_PAGE_SIZE;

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

export type ProviderEndpointGroup = {
  readonly urls: readonly string[];
  readonly mock?: string;
};

export type ProviderRowAdapter = (rows: readonly unknown[]) => AdoptListing[];

interface ProviderConfig {
  readonly source: ListingSource;
  readonly endpointGroups: readonly ProviderEndpointGroup[];
  readonly paginates: boolean;
  readonly hasLanguages: boolean;
  readonly requestInit: (lang: string) => RequestInit;
  readonly adaptRows?: ProviderRowAdapter;
}

// Each provider holds one endpoint group per independent list. Official's listing and series
// endpoints are peer groups; the fallback shelf is the main list plus the hand-written extras that
// the studio no longer publishes; Starfire has one shop endpoint. Every group is fetched and its
// rows merged by id.
export const LISTING_PROVIDERS = {
  official: {
    source: SOURCE_FURMONY,
    endpointGroups: [
      { urls: [OFFICIAL], mock: "listings_sample" },
      { urls: [OFFICIAL_SERIES], mock: "series_sample" },
    ],
    paginates: true,
    hasLanguages: true,
    requestInit: (lang: string): RequestInit => ({
      referrerPolicy: "no-referrer",
      headers: { "Target-Language": lang },
    }),
    adaptRows: undefined,
  },
  fallback: {
    source: SOURCE_FURMONY,
    endpointGroups: [
      {
        urls: MIRROR_HOSTS.map((host) => mirrorFile(host, "listings.json")),
        mock: "listings_sample",
      },
      {
        urls: MIRROR_HOSTS.map((host) =>
          mirrorFile(host, "extra-listings.json"),
        ),
        mock: "extra_listings_sample",
      },
    ],
    paginates: false,
    hasLanguages: false,
    requestInit: () => ({}),
    adaptRows: undefined,
  },
  starfire: {
    source: SOURCE_STARFIRE,
    endpointGroups: [{ urls: [STARFIRE_SHOP_LIST_URL] }],
    paginates: true,
    hasLanguages: false,
    requestInit: () => ({ referrerPolicy: "no-referrer" }),
    adaptRows: (rows) => rows.map((row) => mapStarfireListing(row)),
  },
} as const satisfies Record<string, ProviderConfig>;

export type ListingProvider = keyof typeof LISTING_PROVIDERS;

/** The provider selected by the application. Set this to `official` only after an explicit decision. */
export const LISTING_PROVIDER: ListingProvider = "fallback";

export function providerForMode(rebellion: boolean): ListingProvider {
  return rebellion ? "starfire" : LISTING_PROVIDER;
}

export function sourceForProvider(provider: ListingProvider): ListingSource {
  return LISTING_PROVIDERS[provider].source;
}

export function sourceForMode(rebellion: boolean): ListingSource {
  return sourceForProvider(providerForMode(rebellion));
}

export function listingEndpointGroups(
  provider: ListingProvider = LISTING_PROVIDER,
): readonly ProviderEndpointGroup[] {
  return LISTING_PROVIDERS[provider].endpointGroups;
}

export function providerPaginates(provider: ListingProvider): boolean {
  return LISTING_PROVIDERS[provider].paginates;
}

/** Only the official studio endpoint answers in the language the request asks for; the fallback
 *  file and Starfire's shop are language-neutral. */
export function providerHasLanguages(provider: ListingProvider): boolean {
  return LISTING_PROVIDERS[provider].hasLanguages;
}

export function providerRowAdapter(
  provider: ListingProvider,
): ProviderRowAdapter | undefined {
  return LISTING_PROVIDERS[provider].adaptRows;
}

const pageUrl = (base: string, pageSize?: number, pageNum = 1): string => {
  const qs = new URLSearchParams({ pageNum: String(pageNum) });
  if (pageSize !== undefined) qs.set("pageSize", String(pageSize));
  return `${base}?${qs}`;
};

export function endpointRequestUrls(
  group: readonly string[],
  paginates: boolean,
  pageSize?: number,
  pageNum = 1,
): readonly string[] {
  return paginates
    ? group.map((url) => pageUrl(url, pageSize, pageNum))
    : group;
}

export function listingRequestInit(
  provider: ListingProvider,
  targetLanguage: string,
): RequestInit {
  return LISTING_PROVIDERS[provider].requestInit(targetLanguage);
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

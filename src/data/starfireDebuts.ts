// src/data/starfireDebuts.ts — the Starfire shop's factory photos (出厂照) and showcase photos
// (兽装展示), fetched asynchronously like Furmony's debuts.json. Only the FID series maps onto
// the shop listings; SID/EID characters belong to other series.
import type { AdoptListing } from "../model/types";
import type { Debut } from "./debuts";
import { assetUrl } from "./starfire";
import {
  STARFIRE_FACTORY_PHOTO_LIST_URL,
  STARFIRE_FURSUIT_DISPLAY_LIST_URL,
} from "./starfireApi";
import { API_PAGE_SIZE } from "./apiConfig";

interface StarfirePhotoRow {
  images?: string | null;
  character?: { fid?: string; source?: string | number } | null;
}

interface StarfirePhotoPage {
  code: number;
  total?: number;
  rows?: unknown[];
}

function asRow(value: unknown): StarfirePhotoRow | undefined {
  return value && typeof value === "object"
    ? (value as StarfirePhotoRow)
    : undefined;
}

function pageUrl(base: string, pageNum: number): string {
  const qs = new URLSearchParams({
    pageNum: String(pageNum),
    pageSize: String(API_PAGE_SIZE),
  });
  return `${base}?${qs}`;
}

async function fetchPage(
  base: string,
  pageNum: number,
  signal?: AbortSignal,
): Promise<StarfirePhotoPage> {
  const url = pageUrl(base, pageNum);
  const res = await fetch(url, { referrerPolicy: "no-referrer", signal });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  const data: unknown = await res.json();
  if (
    !data ||
    typeof data !== "object" ||
    (data as StarfirePhotoPage).code !== 200 ||
    !Array.isArray((data as StarfirePhotoPage).rows)
  ) {
    throw new Error(`invalid Starfire debut response from ${url}`);
  }
  return data as StarfirePhotoPage;
}

async function fetchRows(
  base: string,
  signal?: AbortSignal,
): Promise<StarfirePhotoRow[]> {
  const first = await fetchPage(base, 1, signal);
  const rows =
    first.rows?.map(asRow).filter((row): row is StarfirePhotoRow => !!row) ??
    [];
  const total = typeof first.total === "number" ? first.total : 0;
  const pages = total > API_PAGE_SIZE ? Math.ceil(total / API_PAGE_SIZE) : 1;
  for (let pageNum = 2; pageNum <= pages; pageNum++) {
    const next = await fetchPage(base, pageNum, signal);
    const nextRows =
      next.rows?.map(asRow).filter((row): row is StarfirePhotoRow => !!row) ??
      [];
    rows.push(...nextRows);
  }
  return rows;
}

function imageUrls(images: unknown): string[] {
  if (typeof images !== "string") return [];
  return images
    .split(",")
    .map((path) => path.trim())
    .filter(Boolean)
    .map((path) => assetUrl(path))
    .filter((url): url is string => !!url);
}

function fidOf(row: StarfirePhotoRow): string | undefined {
  const fid = row.character?.fid;
  return typeof fid === "string" && fid.startsWith("FID.") ? fid : undefined;
}

/** Map the FID photo rows onto the current shop listings, by FID. Images keep their first-seen
 *  order and are deduplicated. Invalid rows are skipped. */
export function mapStarfireDebuts(
  listings: readonly AdoptListing[],
  factoryRows: readonly unknown[],
  displayRows: readonly unknown[] = [],
): Map<number, Debut> {
  const byFid = new Map<string, number>();
  for (const listing of listings) {
    if (typeof listing.fid === "string" && listing.fid.startsWith("FID.")) {
      byFid.set(listing.fid, listing.adoptId);
    }
  }

  const byListing = new Map<number, Set<string>>();
  const add = (raw: unknown) => {
    const row = asRow(raw);
    if (!row) return;
    const fid = fidOf(row);
    if (!fid) return;
    const adoptId = byFid.get(fid);
    if (adoptId === undefined) return;
    let pictures = byListing.get(adoptId);
    if (!pictures) {
      pictures = new Set<string>();
      byListing.set(adoptId, pictures);
    }
    for (const url of imageUrls(row.images)) pictures.add(url);
  };

  for (const row of factoryRows) add(row);
  for (const row of displayRows) add(row);

  const out = new Map<number, Debut>();
  for (const [adoptId, pictures] of byListing) {
    const list = [...pictures];
    if (list.length > 0) out.set(adoptId, { pictures: list });
  }
  return out;
}

/** Fetch the Starfire photo lists and map them onto the listings currently on screen. A single
 *  endpoint failure still lets the other contribute; only a pair of failures rejects. */
export async function fetchStarfireDebuts(
  listings: readonly AdoptListing[],
  signal?: AbortSignal,
): Promise<Map<number, Debut>> {
  if (listings.length === 0 || signal?.aborted) return new Map();
  const [factory, display] = await Promise.allSettled([
    fetchRows(STARFIRE_FACTORY_PHOTO_LIST_URL, signal),
    fetchRows(STARFIRE_FURSUIT_DISPLAY_LIST_URL, signal),
  ]);
  if (factory.status === "rejected" && !signal?.aborted)
    console.error("[starfire debuts] factoryPhoto failed", factory.reason);
  if (display.status === "rejected" && !signal?.aborted)
    console.error("[starfire debuts] fursuitDisplay failed", display.reason);
  if (factory.status === "rejected" && display.status === "rejected") {
    throw factory.reason;
  }
  const factoryRows = factory.status === "fulfilled" ? factory.value : [];
  const displayRows = display.status === "fulfilled" ? display.value : [];
  return mapStarfireDebuts(listings, factoryRows, displayRows);
}

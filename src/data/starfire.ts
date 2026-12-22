// Starfire Workshop's shop API answers a different shape from Furmony's listings. This module
// turns one of its rows into the gallery's own `AdoptListing` so the cards, filters and stats read
// it without a second model.
import type { AdoptListing, DetailVo } from "../model/types";
import { SOURCE_STARFIRE } from "../model/listingSources";
import { STARFIRE_API_BASE } from "./starfireApi";

export interface StarfireShopRow {
  id: number;
  images?: string | null;
  characterId?: number | null;
  character?: {
    id?: number;
    name?: string;
    fid?: string;
    description?: string;
  } | null;
  speciesId?: number | null;
  species?: { id?: number; name?: string } | null;
  artistId?: number | null;
  artist?: {
    id?: number;
    name?: string;
    avatar?: string;
  } | null;
  /** The time the shop opens this listing for adoption, not the time it was adopted. */
  adoptionTime?: string | null;
  commissionType?: string | number | null;
  estimatedCost?: number | null;
  status?: string | number | null;
  createTime?: string;
  updateTime?: string | null;
  remark?: string | null;
}

export function assetUrl(path: string | undefined): string | undefined {
  if (!path) return undefined;
  if (/^https?:\/\//i.test(path)) return path;
  return `${STARFIRE_API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
}

const BLOCK_TAGS = new Set([
  "P",
  "DIV",
  "LI",
  "UL",
  "OL",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "BLOCKQUOTE",
  "PRE",
  "SECTION",
  "ARTICLE",
  "TR",
  "TD",
  "TH",
]);

const SKIPPED_TAGS = "script,style,noscript,iframe,object,embed,template";

function parseFragment(html: string): Document {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll(SKIPPED_TAGS).forEach((el) => el.remove());
  return doc;
}

function collectText(node: Node, out: string[]): void {
  if (node.nodeType === Node.TEXT_NODE) {
    out.push(node.textContent ?? "");
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const el = node as Element;
  const tag = el.tagName.toUpperCase();
  if (tag === "BR") {
    out.push("\n");
    return;
  }
  for (const child of el.childNodes) collectText(child, out);
  if (BLOCK_TAGS.has(tag)) out.push("\n");
}

function normalizeText(out: string[]): string | undefined {
  const text = out
    .join("")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text || undefined;
}

/** Descriptions arrive as arbitrary HTML. Only the text is wanted here, and it must not reach the
 *  page as markup; DOMParser parses the fragment in an inert document and collectText reads text
 *  nodes only, so scripts and event attributes cannot survive. */
export function htmlToPlainText(html: string | undefined): string | undefined {
  if (!html) return undefined;
  const doc = parseFragment(html);
  const out: string[] = [];
  for (const child of doc.body.childNodes) collectText(child, out);
  return normalizeText(out);
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : undefined;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function asFiniteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

export function mapStarfireListing(raw: unknown): AdoptListing {
  const row = asRecord(raw);
  const id = row ? asFiniteNumber(row.id) : undefined;
  if (!row || id === undefined) {
    throw new Error("invalid Starfire listing row");
  }

  const imagePaths = (asString(row.images) ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const images = imagePaths.map(assetUrl).filter((url): url is string => !!url);
  const details: DetailVo[] | undefined =
    images.length > 0
      ? images.map((detailPicture) => ({ detailPicture }))
      : undefined;
  const character = asRecord(row.character);
  const artist = asRecord(row.artist);
  const species = asRecord(row.species);
  const artistId = asFiniteNumber(row.artistId);
  const artistRecordId = artist ? asFiniteNumber(artist.id) : undefined;
  const characterId = asFiniteNumber(row.characterId);
  const characterRecordId = character
    ? asFiniteNumber(character.id)
    : undefined;
  const painterId = artistId ?? artistRecordId ?? 0;
  const productId = characterId ?? characterRecordId ?? id;
  const estimatedCost = asFiniteNumber(row.estimatedCost) ?? 0;
  const status = row.status === 2 || row.status === "2" ? 1 : 0;
  const speciesName = asString(species?.name);
  const commissionType =
    typeof row.commissionType === "string" ||
    typeof row.commissionType === "number"
      ? String(row.commissionType)
      : undefined;

  return {
    adoptId: id,
    fid: asString(character?.fid),
    adoptName: asString(character?.name),
    paintersId: painterId,
    productId,
    adoptPicture: images[0],
    adoptHeadPicture: images[0],
    harmonyPainterVo: artist
      ? {
          painterid: painterId,
          painterName: asString(artist.name),
          avatarPhoto: assetUrl(asString(artist.avatar)),
        }
      : undefined,
    // The tag keeps Starfire's official species name; stats and filters fold it through
    // model/domain.ts's countedRaceName.
    harmonyRace: speciesName ? { raceName: speciesName } : undefined,
    allcost: estimatedCost,
    nonrecurringExpense: estimatedCost,
    status,
    isLock: 0,
    isShow: 1,
    detailDescription: htmlToPlainText(asString(character?.description)),
    createTime: asString(row.createTime),
    updateTime: asString(row.updateTime),
    openTime: asString(row.adoptionTime),
    commissionType,
    remark: asString(row.remark),
    harmonyAdoptDetails: details,
    source: SOURCE_STARFIRE,
  };
}

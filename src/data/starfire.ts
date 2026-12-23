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

const SKIPPED_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "IFRAME",
  "OBJECT",
  "EMBED",
  "TEMPLATE",
]);

function parseFragment(html: string): Document {
  return new DOMParser().parseFromString(html, "text/html");
}

function collectText(root: Node, out: string[]): void {
  // Iterative traversal: a deeply nested description would overflow the call stack.
  const NEWLINE = null;
  const stack: Array<Node | null> = [];
  const pushChildren = (node: Node, trailingNewline: boolean): void => {
    const children = node.childNodes;
    if (trailingNewline) stack.push(NEWLINE);
    for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]);
  };

  pushChildren(root, false);
  while (stack.length > 0) {
    const item = stack.pop();
    if (item === null) {
      out.push("\n");
      continue;
    }
    if (item === undefined) continue;
    if (item.nodeType === Node.TEXT_NODE) {
      out.push(item.textContent ?? "");
      continue;
    }
    if (item.nodeType !== Node.ELEMENT_NODE) continue;
    const el = item as Element;
    const tag = el.tagName.toUpperCase();
    if (SKIPPED_TAGS.has(tag)) continue;
    if (tag === "BR") {
      out.push("\n");
      continue;
    }
    pushChildren(el, BLOCK_TAGS.has(tag));
  }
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
 *  nodes only, skipping script/style-like elements, so scripts and event attributes cannot survive. */
export function htmlToPlainText(html: string | undefined): string | undefined {
  if (!html) return undefined;
  const doc = parseFragment(html);
  const out: string[] = [];
  collectText(doc.body, out);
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

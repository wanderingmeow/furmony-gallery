// The source table keeps the studio-specific behavior out of the model, cache, stores and
// components. These tests pin the facts that every consumer relies on.
import { describe, expect, it } from "vitest";
import {
  DEFAULT_SOURCE,
  SOURCE_FURMONY,
  SOURCE_STARFIRE,
  isListingSource,
  sourceMeta,
} from "./listingSources";

describe("listing source metadata", () => {
  it("recognizes only the studios the gallery knows", () => {
    expect(isListingSource(SOURCE_FURMONY)).toBe(true);
    expect(isListingSource(SOURCE_STARFIRE)).toBe(true);
    expect(isListingSource("other")).toBe(false);
    expect(isListingSource("toString")).toBe(false);
    expect(isListingSource("constructor")).toBe(false);
    expect(isListingSource("__proto__")).toBe(false);
    expect(isListingSource(undefined)).toBe(false);
  });

  it("treats a row with no source as Furmony", () => {
    expect(sourceMeta(undefined).source).toBe(DEFAULT_SOURCE);
    expect(sourceMeta(undefined).wishlistKey).toBe("furmony_wishlist");
    expect(sourceMeta("constructor" as never).source).toBe(DEFAULT_SOURCE);
  });

  it("keeps the two studios' wishlist keys apart", () => {
    expect(sourceMeta(SOURCE_FURMONY).wishlistKey).toBe("furmony_wishlist");
    expect(sourceMeta(SOURCE_STARFIRE).wishlistKey).toBe(
      "furmony_wishlist_starfire",
    );
  });

  it("points each studio's detail button at its own site", () => {
    expect(sourceMeta(SOURCE_FURMONY).detailUrl(42)).toBe(
      "https://www.furmony.com/product/detail?id=42&type=LYWT",
    );
    expect(sourceMeta(SOURCE_STARFIRE).detailUrl(117)).toBe(
      "https://fur-starfire.com/shop/detail?id=117",
    );
  });

  it("records which studio folds species, paints avatars and reports adoption", () => {
    expect(sourceMeta(SOURCE_FURMONY)).toMatchObject({
      foldSpecies: false,
      showPainterAvatar: false,
      sortDetailPictures: true,
      unavailableByAdopted: false,
      searchIdFromFid: false,
      officialLink: "switch",
    });
    expect(sourceMeta(SOURCE_STARFIRE)).toMatchObject({
      foldSpecies: true,
      showPainterAvatar: true,
      sortDetailPictures: false,
      unavailableByAdopted: true,
      searchIdFromFid: true,
      officialLink: "always",
    });
  });
});

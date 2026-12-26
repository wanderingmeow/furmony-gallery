// What loadData() hands the screen, with the network and the cache held by mocks.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdoptListing } from "../model/types";
import type { ListAnswer } from "../data/api";
import { tr } from "../i18n";
import { SELF_COMMISSION_PAINTER_ID } from "../model/domain";
import { rebellionMode, setRebellionMode } from "./displayStore";

const readCache = vi.fn();
const fetchAllListings = vi.fn();
const mergeListings = vi.fn();
const notifyListingChanges = vi.fn();
const cleanStaleWishlist = vi.fn();

vi.mock("../data/listingCache", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../data/listingCache")>();
  return {
    readCache: () => readCache(),
    mergeListings: (...args: unknown[]) => mergeListings(...args),
    cacheHasSource: actual.cacheHasSource,
    cacheMatches: actual.cacheMatches,
  };
});
vi.mock("../data/api", () => ({
  fetchAllListings: (...args: unknown[]) => fetchAllListings(...args),
}));
vi.mock("./wishlistStore", () => ({
  cleanStaleWishlist: (ids: Set<number>) => cleanStaleWishlist(ids),
}));
vi.mock("./notificationStore", () => ({
  notifyListingChanges: (a: unknown, b: unknown) => notifyListingChanges(a, b),
}));

const { loadData, listingById, listings, loadError, dataReady } =
  await import("./listingsStore");

const row = (
  adoptId: number,
  painterid: number,
  painterName: string,
): AdoptListing => ({
  adoptId,
  paintersId: 1,
  productId: 1,
  harmonyPainterVo: { painterid, painterName },
});
const listedRow = row(2, 77, "某画师");
const selfRow = row(1, SELF_COMMISSION_PAINTER_ID, "自设委托");
const selfTranslated = row(1, SELF_COMMISSION_PAINTER_ID, "Self commission");

beforeEach(() => {
  setRebellionMode(false);
  readCache.mockReset().mockResolvedValue(null);
  fetchAllListings
    .mockReset()
    .mockResolvedValue({ rows: [listedRow], complete: true });
  mergeListings
    .mockReset()
    .mockResolvedValue({ updated: [listedRow], changed: true });
  notifyListingChanges.mockReset();
  cleanStaleWishlist.mockReset();
});

describe("loadData", () => {
  it("keeps a self-commission piece out of the rows the page gets", async () => {
    fetchAllListings.mockResolvedValue({
      rows: [selfRow, listedRow],
      complete: true,
    });
    mergeListings.mockResolvedValue({
      updated: [selfRow, listedRow],
      changed: true,
    });
    await loadData();
    expect(listings().map((l) => l.adoptId)).toEqual([2]);
    expect(listingById(1)).toBe(selfRow);
    expect(listingById(2)).toBe(listedRow);
    expect(listingById(99)).toBeUndefined();
  });

  // The API translates painter names, so the words 「自设委托」 only arrive in Chinese. The id
  // behind them is what stays put across languages.
  it("drops a self-commission piece whose name came back in another language", async () => {
    fetchAllListings.mockResolvedValue({
      rows: [selfTranslated, listedRow],
      complete: true,
    });
    mergeListings.mockResolvedValue({
      updated: [selfTranslated, listedRow],
      changed: true,
    });
    await loadData();
    expect(listings().map((l) => l.adoptId)).toEqual([2]);
  });

  it("applies the same rule to a cache that still holds one", async () => {
    readCache.mockResolvedValue({
      rows: [selfRow, listedRow],
      lang: "zh",
      source: "furmony",
    });
    mergeListings.mockResolvedValue({ updated: [], changed: false });
    await loadData();
    expect(listings().map((l) => l.adoptId)).toEqual([2]);
    expect(listingById(1)).toBe(selfRow);
  });

  // A wrong-language cache never paints and identical rows read as no change; the cold screen
  // takes the answer anyway.
  it("paints a cold screen when the merge sees no change", async () => {
    readCache.mockResolvedValue({
      rows: [listedRow],
      lang: "pa",
      source: "furmony",
    });
    mergeListings.mockResolvedValue({ updated: [listedRow], changed: false });
    await loadData();
    expect(listings().map((l) => l.adoptId)).toEqual([2]);
    expect(dataReady()).toBe(true);
  });

  // A notification offers a page the reader could open, so a piece they cannot reach stays out of
  // the comparison on both sides.
  it("leaves self-commission pieces out of the change comparison", async () => {
    readCache.mockResolvedValue({
      rows: [listedRow],
      lang: "zh",
      source: "furmony",
    });
    fetchAllListings.mockResolvedValue({
      rows: [listedRow, selfRow],
      complete: true,
    });
    mergeListings.mockResolvedValue({
      updated: [listedRow, selfRow],
      changed: true,
    });
    await loadData();
    const call = notifyListingChanges.mock.calls.at(-1);
    expect(call?.[1].map((l: AdoptListing) => l.adoptId)).toEqual([2]);
  });

  // An answer from the language the reader left must not reach the screen.
  it("lets the newest load have the last word", async () => {
    const left = [row(2, 77, "Some artist")];
    const picked = [row(2, 77, "ある画家")];
    let late: (answer: ListAnswer<AdoptListing>) => void = () => {};
    fetchAllListings
      .mockImplementationOnce(
        () =>
          new Promise<ListAnswer<AdoptListing>>((resolve) => {
            late = resolve;
          }),
      )
      .mockImplementationOnce(() =>
        Promise.resolve({ rows: picked, complete: true }),
      );
    mergeListings.mockImplementation(
      (_prev: AdoptListing[], next: AdoptListing[]) =>
        Promise.resolve({ updated: next, changed: true }),
    );

    const first = loadData();
    // The first request has to be on its way before the second pick lands.
    await vi.waitFor(() => expect(fetchAllListings).toHaveBeenCalledTimes(1));
    await loadData();
    const names = () => listings().map((l) => l.harmonyPainterVo?.painterName);
    expect(names()).toEqual(["ある画家"]);

    late({ rows: left, complete: true });
    await first;
    expect(names()).toEqual(["ある画家"]);
    expect(notifyListingChanges).toHaveBeenCalledTimes(1);
  });

  // A list that never answered left its rows out, which is not proof that the site dropped them. So
  // a half answer removes nothing the reader saved.
  it("keeps the saved list whole when a list never answered", async () => {
    fetchAllListings.mockResolvedValue({ rows: [listedRow], complete: false });
    mergeListings.mockResolvedValue({ updated: [listedRow], changed: true });
    await loadData();
    expect(cleanStaleWishlist).not.toHaveBeenCalled();
  });

  it("removes a saved listing that a full answer no longer holds", async () => {
    mergeListings.mockResolvedValue({ updated: [listedRow], changed: true });
    await loadData();
    expect(cleanStaleWishlist).toHaveBeenCalledWith(new Set([2]));
  });

  // Rows stay on screen, so a silent failure would look like a good load. The rows that list held
  // are gone, and the reader is the one who has to be told.
  it("reports a list that never answered as a failed list", async () => {
    fetchAllListings.mockResolvedValue({ rows: [listedRow], complete: false });
    mergeListings.mockResolvedValue({ updated: [listedRow], changed: true });
    await loadData();
    expect(loadError()?.title).toBe(tr("error.loadTitle"));
  });

  it("shows no dialog when every list answered", async () => {
    await loadData();
    expect(loadError()).toBeNull();
  });

  it("asks the Starfire provider when rebellion mode is on", async () => {
    setRebellionMode(true);
    await loadData();
    expect(rebellionMode()).toBe(true);
    expect(fetchAllListings).toHaveBeenCalledWith(
      undefined,
      expect.any(AbortSignal),
      "zh",
      "starfire",
    );
  });

  it("does not paint a cache from another studio", async () => {
    const starfireRow = { ...listedRow, source: "starfire" as const };
    // Start from the Furmony shelf so the switch is a real source change, whatever the previous
    // test left in the module.
    setRebellionMode(false);
    await loadData();
    cleanStaleWishlist.mockReset();

    setRebellionMode(true);
    readCache.mockResolvedValue({
      rows: [listedRow],
      lang: "zh",
      source: "furmony",
    });
    fetchAllListings.mockResolvedValue({
      rows: [starfireRow],
      complete: true,
    });
    mergeListings.mockResolvedValue({
      updated: [starfireRow],
      changed: true,
    });
    await loadData();
    expect(listings()).toEqual([starfireRow]);
    expect(cleanStaleWishlist).not.toHaveBeenCalled();
  });
});

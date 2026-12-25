// Tests that both endpoints really end up in the result. In tests api.ts reads the saved
// copies in agent/*.json instead of calling the site, so this needs no network — and those
// copies are gitignored, hence the skip.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AdoptListing } from "../model/types";
import { LIST_PAGE_SIZE } from "./listingProviders";

const fixtures = import.meta.glob("../../agent/*_sample.json");
const haveFixtures = Object.keys(fixtures).length >= 2;
const twFixtures = import.meta.glob("../../agent/*_sample.zh_tw.json");
const haveTwFixtures = Object.keys(twFixtures).length >= 2;

describe.skipIf(!haveFixtures)(
  "fetchAllListings combines both endpoints",
  () => {
    it("appends the 新作登场 rows onto the main list with no duplicate ids", async () => {
      const { fetchAllListings } = await import("./api");
      const { rows, complete } = await fetchAllListings(
        undefined,
        undefined,
        undefined,
        "official",
      );
      // Both lists answer here, so this load is complete.
      expect(complete).toBe(true);

      const ids = rows.map((l: AdoptListing) => l.adoptId);
      expect(new Set(ids).size).toBe(ids.length); // every id appears exactly once

      // these three only exist on the 新作登场 endpoint — drop that request or the merge and
      // they silently vanish from the whole app
      for (const debutId of [2831, 2832, 2833]) expect(ids).toContain(debutId);
    });
  },
);

describe.skipIf(!haveTwFixtures)(
  "fetchAllListings keeps one language for one load",
  () => {
    it("asks both lists in the language the load was given", async () => {
      const { fetchAllListings } = await import("./api");
      const { rows } = await fetchAllListings(
        1,
        undefined,
        "zh_tw",
        "official",
      );

      // 2868 only comes from the 新作登场 list, which is the second request of the load
      expect(
        rows.find((l: AdoptListing) => l.adoptId === 2868)?.harmonyPainterVo
          ?.painterName,
      ).toBe("神秘組織");
      expect(
        rows.find((l: AdoptListing) => l.adoptId === 2867)?.harmonyPainterVo
          ?.painterName,
      ).toBe("神秘組織");
    });
  },
);

describe.skipIf(!haveFixtures)(
  "fetchAllListings reads the fallback shelf by default",
  () => {
    it("returns the shelf without duplicate ids", async () => {
      const { fetchAllListings } = await import("./api");
      const { rows, complete } = await fetchAllListings();
      expect(complete, "the fallback shelf is complete").toBe(true);

      const ids = rows.map((l: AdoptListing) => l.adoptId);
      expect(new Set(ids).size, "ids are unique").toBe(ids.length);
      expect(ids, "the extra listing is in the fallback shelf").toContain(1);
    });
  },
);

describe("listing provider selection", () => {
  it("uses the fallback provider by default", async () => {
    const { LISTING_PROVIDER, listingEndpointGroups, listingRequestInit } =
      await import("./listingProviders");
    expect(LISTING_PROVIDER, "default provider").toBe("fallback");
    expect(listingEndpointGroups("fallback"), "fallback mirrors").toEqual([
      {
        urls: [
          "https://testingcf.jsdelivr.net/gh/wanderingmeow/furmony-gallery@static/listings.json",
          "https://gcore.jsdelivr.net/gh/wanderingmeow/furmony-gallery@static/listings.json",
          "https://fastly.jsdelivr.net/gh/wanderingmeow/furmony-gallery@static/listings.json",
          "https://raw.githubusercontent.com/wanderingmeow/furmony-gallery/static/listings.json",
        ],
        mock: "listings_sample",
      },
      {
        urls: [
          "https://testingcf.jsdelivr.net/gh/wanderingmeow/furmony-gallery@static/extra-listings.json",
          "https://gcore.jsdelivr.net/gh/wanderingmeow/furmony-gallery@static/extra-listings.json",
          "https://fastly.jsdelivr.net/gh/wanderingmeow/furmony-gallery@static/extra-listings.json",
          "https://raw.githubusercontent.com/wanderingmeow/furmony-gallery/static/extra-listings.json",
        ],
        mock: "extra_listings_sample",
      },
    ]);
    expect(
      listingRequestInit(LISTING_PROVIDER, "zh"),
      "fallback sends no official header",
    ).toEqual({});
  });

  it("keeps the official listing and series endpoints as peer groups", async () => {
    const { endpointRequestUrls, listingEndpointGroups } =
      await import("./listingProviders");
    expect(listingEndpointGroups("official"), "official groups").toEqual([
      {
        urls: ["https://apo.furmony.com/adopt/HarmonyAdopt/entrustAdopt/list"],
        mock: "listings_sample",
      },
      {
        urls: ["https://apo.furmony.com/adopt/HarmonyAdopt/productSeries/list"],
        mock: "series_sample",
      },
    ]);
    expect(
      endpointRequestUrls(
        listingEndpointGroups("official")[0].urls,
        true,
        LIST_PAGE_SIZE,
        2,
      ),
      "official listing page URL",
    ).toEqual([
      "https://apo.furmony.com/adopt/HarmonyAdopt/entrustAdopt/list?pageNum=2&pageSize=2000",
    ]);
    expect(
      endpointRequestUrls(
        listingEndpointGroups("official")[1].urls,
        true,
        LIST_PAGE_SIZE,
        1,
      ),
      "official series page URL",
    ).toEqual([
      "https://apo.furmony.com/adopt/HarmonyAdopt/productSeries/list?pageNum=1&pageSize=2000",
    ]);
    expect(
      endpointRequestUrls(
        listingEndpointGroups("official")[0].urls,
        true,
        undefined,
        1,
      ),
      "official without pageSize asks the API default",
    ).toEqual([
      "https://apo.furmony.com/adopt/HarmonyAdopt/entrustAdopt/list?pageNum=1",
    ]);
    expect(
      endpointRequestUrls(
        listingEndpointGroups("official")[0].urls,
        true,
        100,
        1,
      ),
      "custom pageSize is kept",
    ).toEqual([
      "https://apo.furmony.com/adopt/HarmonyAdopt/entrustAdopt/list?pageNum=1&pageSize=100",
    ]);
  });

  it("uses Starfire's shop endpoint and sends no referer", async () => {
    const { listingEndpointGroups, listingRequestInit } =
      await import("./listingProviders");
    expect(listingEndpointGroups("starfire"), "starfire group").toEqual([
      { urls: ["https://fur-starfire.com/prod-api/cshop/shop/list"] },
    ]);
    expect(
      listingRequestInit("starfire", "zh"),
      "starfire sends no referer",
    ).toEqual({ referrerPolicy: "no-referrer" });
  });

  it("pairs each provider mode with its source, language ability and mock fixture", async () => {
    const {
      listingEndpointGroups,
      providerForMode,
      providerHasLanguages,
      sourceForProvider,
    } = await import("./listingProviders");
    expect(providerForMode(false)).toBe("fallback");
    expect(providerForMode(true)).toBe("starfire");
    expect(sourceForProvider("fallback")).toBe("furmony");
    expect(sourceForProvider("starfire")).toBe("starfire");
    expect(providerHasLanguages("official")).toBe(true);
    expect(providerHasLanguages("fallback")).toBe(false);
    expect(providerHasLanguages("starfire")).toBe(false);
    expect(listingEndpointGroups("official")[0].mock).toBe("listings_sample");
    expect(listingEndpointGroups("official")[1].mock).toBe("series_sample");
    expect(listingEndpointGroups("fallback")[0].mock).toBe("listings_sample");
    expect(listingEndpointGroups("starfire")[0].mock).toBeUndefined();
  });
});

describe("starfire provider", () => {
  it("maps shop rows into gallery listings", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            code: 200,
            total: 1,
            msg: "查询成功",
            rows: [
              {
                id: 125,
                images: "/profile/upload/a.jpg",
                characterId: 204,
                character: {
                  name: "炽澄",
                  fid: "FID.000117",
                  description: "<p>你好</p>",
                },
                species: { name: "恶魔龙" },
                artistId: 12,
                artist: {
                  id: 12,
                  name: "TiMowViks",
                  avatar: "/profile/upload/a.jpg",
                },
                estimatedCost: 27000,
                status: 2,
                createTime: "2026-11-10 15:59:00",
              },
            ],
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);
    try {
      const { fetchAllListings } = await import("./api");
      const { rows, complete } = await fetchAllListings(
        1,
        undefined,
        "zh",
        "starfire",
      );
      expect(complete).toBe(true);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        adoptId: 125,
        fid: "FID.000117",
        adoptName: "炽澄",
        harmonyRace: { raceName: "恶魔龙" },
        status: 1,
        source: "starfire",
      });
      expect(fetchMock).toHaveBeenCalledWith(
        "https://fur-starfire.com/prod-api/cshop/shop/list?pageNum=1&pageSize=2000",
        expect.objectContaining({ referrerPolicy: "no-referrer" }),
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("keeps Starfire detail images in the shop's order", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            code: 200,
            total: 1,
            msg: "查询成功",
            rows: [
              {
                id: 1,
                images: "/profile/upload/b.jpg,/profile/upload/a.jpg",
                character: { name: "测试" },
                status: "1",
              },
            ],
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);
    try {
      const { fetchAllListings } = await import("./api");
      const { rows } = await fetchAllListings(1, undefined, "zh", "starfire");
      expect(rows[0].harmonyAdoptDetails?.map((d) => d.detailPicture)).toEqual([
        "https://fur-starfire.com/prod-api/profile/upload/b.jpg",
        "https://fur-starfire.com/prod-api/profile/upload/a.jpg",
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("official provider failure handling", () => {
  it("keeps the main list when the debut list fails", async () => {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, _init?: RequestInit) => {
        const url = String(input);
        if (url.includes("productSeries/list")) throw new Error("series down");
        return new Response(
          JSON.stringify({
            code: 200,
            total: 1,
            rows: [{ adoptId: 1, paintersId: 1, productId: 1 }],
          }),
          { status: 200 },
        );
      },
    );
    vi.stubGlobal("fetch", fetchMock);
    try {
      const { fetchAllListings } = await import("./api");
      const { rows, complete } = await fetchAllListings(
        1,
        undefined,
        "xx",
        "official",
      );
      expect(complete, "the load is a half answer").toBe(false);
      expect(
        rows.map((l) => l.adoptId),
        "the main list stays",
      ).toEqual([1]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

// The API's own order for these two lists is not fixed - see api.ts.
describe("listAnswer", () => {
  // An empty list and a failed request have to arrive as different values, because the app rewrites
  // saved data whenever it believes the site answered in full.
  it("reads an empty list as an answer", async () => {
    const { listAnswer } = await import("./api");
    expect(
      await listAnswer(
        () => Promise.resolve([]),
        () => {},
      ),
    ).toEqual({
      rows: [],
      complete: true,
    });
  });

  it("keeps a failure apart from an empty list", async () => {
    const { listAnswer } = await import("./api");
    const misses: unknown[] = [];
    const answer = await listAnswer(
      () => Promise.reject(new Error("timeout")),
      (e) => misses.push(e),
    );
    expect(answer).toEqual({ rows: [], complete: false });
    expect(misses).toHaveLength(1);
  });
});

describe("sortColorsAndPictures", () => {
  const row = (over: Partial<AdoptListing>): AdoptListing => ({
    adoptId: 1,
    paintersId: 1,
    productId: 1,
    ...over,
  });

  it("puts colors in colorId order", async () => {
    const { sortColorsAndPictures } = await import("./api");
    const settled = sortColorsAndPictures(
      row({ harmonyAdoptColorVos: [{ colorId: 4 }, { colorId: 1 }] }),
    );
    expect(settled.harmonyAdoptColorVos!.map((c) => c.colorId)).toEqual([1, 4]);
  });

  it("puts pictures in path order, ignoring the signature", async () => {
    const { sortColorsAndPictures } = await import("./api");
    const settled = sortColorsAndPictures(
      row({
        harmonyAdoptDetails: [
          { detailPicture: "https://cdn/b.png?q-signature=zzz" },
          { detailPicture: "https://cdn/a.jpg?q-signature=aaa" },
        ],
      }),
    );
    expect(settled.harmonyAdoptDetails!.map((d) => d.detailPicture)).toEqual([
      "https://cdn/a.jpg?q-signature=aaa",
      "https://cdn/b.png?q-signature=zzz",
    ]);
  });

  it("leaves a row without those lists alone", async () => {
    const { sortColorsAndPictures } = await import("./api");
    expect(sortColorsAndPictures(row({})).harmonyAdoptColorVos).toBeUndefined();
  });
});

// The timings are what this test is about: a retry that fires immediately gets the same challenge
// page back from the WAF.
describe("withRetry", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns the first success without waiting", async () => {
    vi.useFakeTimers();
    const { withRetry } = await import("./api");
    let calls = 0;
    const done = withRetry(3, async () => {
      calls++;
      return "ok";
    });
    await expect(done).resolves.toBe("ok");
    expect(calls).toBe(1);
  });

  it("waits 400ms before the second attempt and 1200ms more before the third", async () => {
    vi.useFakeTimers();
    const { withRetry } = await import("./api");
    let calls = 0;
    const done = withRetry(3, async () => {
      calls++;
      if (calls < 3) throw new Error("challenge");
      return "ok";
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(calls).toBe(1);
    await vi.advanceTimersByTimeAsync(399);
    expect(calls).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(calls).toBe(2);
    await vi.advanceTimersByTimeAsync(1199);
    expect(calls).toBe(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(calls).toBe(3);
    await expect(done).resolves.toBe("ok");
  });

  // A load the reader walked away from has no reason to sit through the waits.
  it("stops trying once the request is cancelled", async () => {
    const { withRetry } = await import("./api");
    const controller = new AbortController();
    let calls = 0;
    const done = withRetry(
      3,
      async () => {
        calls++;
        controller.abort();
        throw new Error("aborted");
      },
      controller.signal,
    );
    await expect(done).rejects.toThrow("aborted");
    expect(calls).toBe(1);
  });

  it("gives up with the last error", async () => {
    vi.useFakeTimers();
    const { withRetry } = await import("./api");
    let calls = 0;
    const done = withRetry(2, async () => {
      calls++;
      throw new Error(`attempt ${calls} failed`);
    });
    // The expectation is attached before the clock moves, so the rejection has a handler the moment
    // it exists.
    const settles = expect(done).rejects.toThrow("attempt 2 failed");
    await vi.advanceTimersByTimeAsync(5000);
    await settles;
    expect(calls).toBe(2);
  });
});

// The boundaries below are for a list that outgrows one page. They are written in page widths,
// because the row count changes over time.
describe("missingPages", () => {
  const P = LIST_PAGE_SIZE;
  const cases: [number, number[]][] = [
    [0, []],
    [P - 1, []],
    [P, []],
    [P + 1, [2]],
    [P * 2, [2]],
    [P * 2 + 1, [2, 3]],
  ];

  for (const [total, want] of cases) {
    it(`leaves ${want.length ? want.join(" and ") : "no page"} for a list of ${total}`, async () => {
      const { missingPages } = await import("./api");
      expect(missingPages(total)).toEqual(want);
    });
  }
});

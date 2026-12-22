// The Starfire debut loader maps the shop's factory/showcase photos onto the current shop
// listings by FID. SID/EID rows belong to other series and stay out.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AdoptListing } from "../model/types";
import { fetchStarfireDebuts, mapStarfireDebuts } from "./starfireDebuts";

const listing = (adoptId: number, fid?: string): AdoptListing => ({
  adoptId,
  fid,
  paintersId: 1,
  productId: 1,
  source: "starfire",
});

describe("mapStarfireDebuts", () => {
  it("maps FID photo rows to shop listings and ignores SID/EID rows", () => {
    const factoryRows = [
      {
        images: "/a.jpg,/b.jpg",
        character: { fid: "FID.000117", source: "1" },
      },
      {
        images: "/sid.jpg",
        character: { fid: "SID.000100", source: "2" },
      },
      {
        images: "/eid.jpg",
        character: { fid: "EID.000001", source: "3" },
      },
    ];
    const displayRows = [
      {
        images: "/d.jpg,/a.jpg",
        character: { fid: "FID.000117", source: "1" },
      },
    ];
    const mapped = mapStarfireDebuts(
      [listing(125, "FID.000117")],
      factoryRows,
      displayRows,
    );
    expect(mapped.get(125)?.pictures).toEqual([
      "https://fur-starfire.com/prod-api/a.jpg",
      "https://fur-starfire.com/prod-api/b.jpg",
      "https://fur-starfire.com/prod-api/d.jpg",
    ]);
  });

  it("matches by FID, not the internal shop id", () => {
    const mapped = mapStarfireDebuts(
      [listing(125, "FID.000117")],
      [{ images: "/a.jpg", character: { fid: "FID.000999" } }],
    );
    expect(mapped.size).toBe(0);
  });

  it("skips rows with missing or non-string images", () => {
    const mapped = mapStarfireDebuts(
      [listing(125, "FID.000117")],
      [
        {
          images: 123 as unknown as string,
          character: { fid: "FID.000117" },
        },
        { images: null, character: { fid: "FID.000117" } },
        { images: "", character: { fid: "FID.000117" } },
      ],
    );
    expect(mapped.size).toBe(0);
  });

  it("skips malformed rows", () => {
    const mapped = mapStarfireDebuts(
      [listing(125, "FID.000117")],
      [
        null,
        "not a row",
        42,
        { character: null },
        { images: "/a.jpg", character: { fid: "FID.000117" } },
      ],
    );
    expect(mapped.get(125)?.pictures).toEqual([
      "https://fur-starfire.com/prod-api/a.jpg",
    ]);
  });

  it("keeps the first-seen image order and deduplicates", () => {
    const mapped = mapStarfireDebuts(
      [listing(125, "FID.000117")],
      [{ images: "/b.jpg,/a.jpg", character: { fid: "FID.000117" } }],
      [{ images: "/a.jpg,/c.jpg", character: { fid: "FID.000117" } }],
    );
    expect(mapped.get(125)?.pictures).toEqual([
      "https://fur-starfire.com/prod-api/b.jpg",
      "https://fur-starfire.com/prod-api/a.jpg",
      "https://fur-starfire.com/prod-api/c.jpg",
    ]);
  });
});

describe("fetchStarfireDebuts", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("fetches both lists and maps them", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("factoryPhoto")) {
        return {
          ok: true,
          json: async () => ({
            code: 200,
            rows: [{ images: "/f.jpg", character: { fid: "FID.000117" } }],
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          code: 200,
          rows: [{ images: "/d.jpg", character: { fid: "FID.000117" } }],
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);
    const mapped = await fetchStarfireDebuts([listing(125, "FID.000117")]);
    expect(mapped.get(125)?.pictures).toEqual([
      "https://fur-starfire.com/prod-api/f.jpg",
      "https://fur-starfire.com/prod-api/d.jpg",
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("still uses the other list when one endpoint fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("factoryPhoto")) throw new Error("factory down");
      return {
        ok: true,
        json: async () => ({
          code: 200,
          rows: [{ images: "/d.jpg", character: { fid: "FID.000117" } }],
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);
    const mapped = await fetchStarfireDebuts([listing(125, "FID.000117")]);
    expect(mapped.get(125)?.pictures).toEqual([
      "https://fur-starfire.com/prod-api/d.jpg",
    ]);
  });

  it("returns an empty map when one endpoint fails and the other has no rows", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("factoryPhoto")) throw new Error("factory down");
      return {
        ok: true,
        json: async () => ({ code: 200, total: 0, rows: [] }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);
    const mapped = await fetchStarfireDebuts([listing(125, "FID.000117")]);
    expect(mapped.size).toBe(0);
  });

  it("skips malformed rows from the API", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes("factoryPhoto")) {
        return {
          ok: true,
          json: async () => ({
            code: 200,
            rows: [
              null,
              "bad",
              42,
              { images: "/f.jpg", character: { fid: "FID.000117" } },
            ],
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({ code: 200, rows: [{ images: 123 }] }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);
    const mapped = await fetchStarfireDebuts([listing(125, "FID.000117")]);
    expect(mapped.get(125)?.pictures).toEqual([
      "https://fur-starfire.com/prod-api/f.jpg",
    ]);
  });

  it("fetches additional pages when total exceeds the page size", async () => {
    const urls: string[] = [];
    const fetchMock = vi.fn(async (url: string) => {
      urls.push(url);
      const parsed = new URL(url);
      if (parsed.pathname.includes("factoryPhoto")) {
        const page = parsed.searchParams.get("pageNum");
        return {
          ok: true,
          json: async () => ({
            code: 200,
            total: 2001,
            rows: [
              {
                images: page === "1" ? "/f1.jpg" : "/f2.jpg",
                character: { fid: "FID.000117" },
              },
            ],
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({ code: 200, total: 0, rows: [] }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);
    const mapped = await fetchStarfireDebuts([listing(125, "FID.000117")]);
    expect(mapped.get(125)?.pictures).toEqual([
      "https://fur-starfire.com/prod-api/f1.jpg",
      "https://fur-starfire.com/prod-api/f2.jpg",
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(
      urls.some(
        (url) => url.includes("factoryPhoto") && url.includes("pageNum=2"),
      ),
    ).toBe(true);
  });

  it("passes the abort signal to both endpoint requests", async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.signal).toBe(controller.signal);
      controller.abort();
      throw new DOMException("aborted", "AbortError");
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      fetchStarfireDebuts([listing(125, "FID.000117")], controller.signal),
    ).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not fetch when the signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const mapped = await fetchStarfireDebuts(
      [listing(125, "FID.000117")],
      controller.signal,
    );
    expect(mapped.size).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects when both lists fail", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("down");
      }),
    );
    await expect(
      fetchStarfireDebuts([listing(125, "FID.000117")]),
    ).rejects.toThrow();
  });

  it("does not fetch when there are no listings", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const mapped = await fetchStarfireDebuts([]);
    expect(mapped.size).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

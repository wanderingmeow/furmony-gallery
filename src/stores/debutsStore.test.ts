// debutsStore picks the shelf's albums: Furmony reads debuts.json, Starfire fetches the shop's
// factory/showcase lists. Both are asynchronous signals the screen reads.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdoptListing } from "../model/types";

const state = vi.hoisted(() => ({
  mode: { rebellion: false },
  rows: [] as AdoptListing[],
  starfireFetch: vi.fn(),
}));

vi.mock("./displayStore", () => ({
  rebellionMode: () => state.mode.rebellion,
}));
vi.mock("./listingsStore", () => ({
  listings: () => state.rows,
}));
vi.mock("../data/starfireDebuts", () => ({
  fetchStarfireDebuts: (listings: readonly AdoptListing[]) =>
    state.starfireFetch(listings),
}));

let mod: typeof import("./debutsStore");

beforeEach(async () => {
  vi.resetModules();
  state.mode.rebellion = false;
  state.rows = [];
  state.starfireFetch.mockReset();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      json: async () => ({ 1: { pictures: ["https://example/a.jpg"] } }),
    })),
  );
  mod = await import("./debutsStore");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("debutsStore", () => {
  it("returns the Starfire map in rebellion mode", async () => {
    state.mode.rebellion = true;
    const rows: AdoptListing[] = [
      {
        adoptId: 125,
        fid: "FID.000117",
        paintersId: 1,
        productId: 1,
        source: "starfire",
      },
    ];
    state.rows = rows;
    state.starfireFetch.mockResolvedValue(
      new Map([[125, { pictures: ["https://example/starfire.jpg"] }]]),
    );
    await mod.loadDebuts();
    expect(mod.debuts().get(125)?.pictures).toEqual([
      "https://example/starfire.jpg",
    ]);
    expect(mod.hasDebutAlbum(125)).toBe(true);
    expect(state.starfireFetch).toHaveBeenCalledWith(rows);
  });

  it("reads debuts.json in Furmony mode and does not fetch Starfire photos", async () => {
    await mod.loadDebuts();
    expect(mod.debuts().get(1)?.pictures).toEqual(["https://example/a.jpg"]);
    expect(mod.hasDebutAlbum(1)).toBe(true);
    expect(state.starfireFetch).not.toHaveBeenCalled();
  });
});

// The rebellion switch is unlocked by visiting a URL whose query carries `rebel`, and the unlock
// is remembered for later visits.
import { beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
  window.history.replaceState({}, "", "/");
});

describe("rebellion unlock", () => {
  it("unlocks the switch and turns the mode on when the query carries rebel", async () => {
    window.history.replaceState({}, "", "/?rebel");
    const mod = await import("./displayStore");
    expect(mod.rebellionUnlocked()).toBe(true);
    expect(mod.rebellionMode()).toBe(true);
    expect(localStorage.getItem("rebellion_unlocked")).toBe("1");
    expect(localStorage.getItem("rebellion_mode")).toBe("1");
    expect(window.location.search).toContain("rebel");
  });

  it("remembers a previous unlock without the query", async () => {
    localStorage.setItem("rebellion_unlocked", "1");
    const mod = await import("./displayStore");
    expect(mod.rebellionUnlocked()).toBe(true);
  });

  it("stays hidden when neither the query nor a stored unlock exists", async () => {
    const mod = await import("./displayStore");
    expect(mod.rebellionUnlocked()).toBe(false);
  });

  it("unlocks when the mode itself was already stored", async () => {
    localStorage.setItem("rebellion_mode", "1");
    const mod = await import("./displayStore");
    expect(mod.rebellionUnlocked()).toBe(true);
    expect(localStorage.getItem("rebellion_unlocked")).toBe("1");
    expect(window.location.search).toBe("?rebel");
  });

  it("unlocks when the mode is turned on", async () => {
    const mod = await import("./displayStore");
    mod.setRebellionMode(true);
    expect(mod.rebellionUnlocked()).toBe(true);
    expect(localStorage.getItem("rebellion_unlocked")).toBe("1");
    expect(window.location.search).toBe("?rebel");
  });

  it("keeps other query parameters when rebel is added", async () => {
    window.history.replaceState({}, "", "/?sort=priceAsc");
    const mod = await import("./displayStore");
    mod.setRebellionMode(true);
    const params = new URLSearchParams(window.location.search);
    expect(params.has("rebel")).toBe(true);
    expect(params.get("sort")).toBe("priceAsc");
  });

  it("removes rebel when the mode is turned off, keeping other query parameters", async () => {
    window.history.replaceState({}, "", "/?rebel&sort=priceAsc");
    const mod = await import("./displayStore");
    mod.setRebellionMode(false);
    const params = new URLSearchParams(window.location.search);
    expect(params.has("rebel")).toBe(false);
    expect(params.get("sort")).toBe("priceAsc");
  });

  it("turns the mode on when the address later gains rebel", async () => {
    const mod = await import("./displayStore");
    expect(mod.rebellionMode()).toBe(false);
    window.history.replaceState({}, "", "/?rebel");
    mod.applyRebelQuery();
    expect(mod.rebellionMode()).toBe(true);
    expect(localStorage.getItem("rebellion_mode")).toBe("1");
  });
});

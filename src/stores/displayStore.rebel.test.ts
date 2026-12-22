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
  });

  it("unlocks when the mode is turned on", async () => {
    const mod = await import("./displayStore");
    mod.setRebellionMode(true);
    expect(mod.rebellionUnlocked()).toBe(true);
    expect(localStorage.getItem("rebellion_unlocked")).toBe("1");
  });
});

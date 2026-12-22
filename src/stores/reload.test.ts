// reload.ts coordinates the shelf load with its debut pictures: Furmony's debuts.json starts
// beside the list request, while Starfire's photos wait for the listings they map onto.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  mode: { rebellion: false },
  loadData: vi.fn(),
  loadDebuts: vi.fn(),
}));

vi.mock("./displayStore", () => ({
  rebellionMode: () => state.mode.rebellion,
}));
vi.mock("./listingsStore", () => ({
  loadData: () => state.loadData(),
}));
vi.mock("./debutsStore", () => ({
  loadDebuts: () => state.loadDebuts(),
}));

type ReloadModule = typeof import("./reload");
let mod: ReloadModule;

function deferred(): {
  promise: Promise<void>;
  resolve: () => void;
  reject: (err: unknown) => void;
} {
  let resolve = () => {};
  let reject = (_err: unknown) => {};
  const promise = new Promise<void>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

beforeEach(async () => {
  vi.resetModules();
  state.mode.rebellion = false;
  state.loadData.mockReset();
  state.loadDebuts.mockReset();
  mod = await import("./reload");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("loadListingsAndDebuts", () => {
  it("starts Furmony's debuts.json beside the list request", async () => {
    const load = deferred();
    state.loadData.mockReturnValue(load.promise);
    mod.loadListingsAndDebuts();
    expect(state.loadDebuts).toHaveBeenCalledTimes(1);
    expect(state.loadData).toHaveBeenCalledTimes(1);
    load.resolve();
    await load.promise;
    await vi.waitFor(() => expect(state.loadDebuts).toHaveBeenCalledTimes(1));
  });

  it("waits for Starfire listings before fetching their photos", async () => {
    state.mode.rebellion = true;
    const load = deferred();
    state.loadData.mockReturnValue(load.promise);
    mod.loadListingsAndDebuts();
    expect(state.loadDebuts).not.toHaveBeenCalled();
    expect(state.loadData).toHaveBeenCalledTimes(1);
    load.resolve();
    await load.promise;
    await vi.waitFor(() => expect(state.loadDebuts).toHaveBeenCalledTimes(1));
  });

  it("uses the mode at the moment the listings arrive", async () => {
    const load = deferred();
    state.loadData.mockReturnValue(load.promise);
    mod.loadListingsAndDebuts();
    expect(state.loadDebuts).toHaveBeenCalledTimes(1);
    state.mode.rebellion = true;
    load.resolve();
    await load.promise;
    await vi.waitFor(() => expect(state.loadDebuts).toHaveBeenCalledTimes(2));
  });

  it("still loads Starfire debuts when the list load rejects", async () => {
    state.mode.rebellion = true;
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const load = deferred();
    state.loadData.mockReturnValue(load.promise);
    mod.loadListingsAndDebuts();
    expect(state.loadDebuts).not.toHaveBeenCalled();
    load.reject(new Error("boom"));
    await load.promise.catch(() => {});
    await vi.waitFor(() => expect(state.loadDebuts).toHaveBeenCalledTimes(1));
    expect(error).toHaveBeenCalled();
  });
});

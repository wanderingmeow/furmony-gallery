// Tests for notifyListingChanges. No network, no rendering: a signal can be read outside a
// component, so the diff can be called directly.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdoptListing } from "../model/types";

let mod: typeof import("./notificationStore");
beforeEach(async () => {
  sessionStorage.removeItem("furmony_notifications");
  vi.resetModules(); // fresh module → the queue and uid counter start empty
  mod = await import("./notificationStore");
});

function listing(overrides: Partial<AdoptListing> = {}): AdoptListing {
  return {
    adoptId: 1,
    paintersId: 1,
    productId: 0,
    adoptName: "墨牙",
    nonrecurringExpense: 30800,
    ...overrides,
  };
}

function starfire(overrides: Partial<AdoptListing> = {}): AdoptListing {
  return listing({
    source: "starfire",
    fid: "FID.000117",
    ...overrides,
  });
}

// run a diff and return whatever it queued (one diff per test — the queue accumulates)
function diff(oldRows: AdoptListing[], newRows: AdoptListing[]) {
  mod.notifyListingChanges(oldRows, newRows);
  return mod.getNotifications();
}

describe("notifyListingChanges", () => {
  it("reports a lock flip and a price change as two separate notifications", () => {
    const out = diff(
      [listing({ isLock: 0, nonrecurringExpense: 30800 })],
      [listing({ isLock: 2, nonrecurringExpense: 33000 })],
    );
    expect(out).toMatchObject([
      { kind: "lock", isLocked: true },
      { kind: "price", from: 30800, to: 33000 },
    ]);
  });

  it("says nothing while a listing is only on hold", () => {
    // The site reserves a listing for the first buyer for 10 minutes, and most of those
    // reservations end without payment.
    expect(
      diff([listing({ isLock: 0 })], [listing({ isLock: 1 })]),
    ).toHaveLength(0);
    expect(
      diff([listing({ isLock: 1 })], [listing({ isLock: 0 })]),
    ).toHaveLength(0);
    expect(
      diff([listing({ isLock: 1 })], [listing({ isLock: 1 })]),
    ).toHaveLength(0);
  });

  it("notifies when the deposit is paid", () => {
    expect(
      diff([listing({ isLock: 1 })], [listing({ isLock: 2 })]),
    ).toMatchObject([{ kind: "lock", isLocked: true }]);
  });

  it("notifies when the lock ends", () => {
    expect(
      diff([listing({ isLock: 2 })], [listing({ isLock: 0 })]),
    ).toMatchObject([{ kind: "lock", isLocked: false }]);
  });

  it("notifies when a paid lock becomes a hold", () => {
    // The paid lock ended, so the reader should hear about it, even though the card still
    // shows a lock.
    expect(
      diff([listing({ isLock: 2 })], [listing({ isLock: 1 })]),
    ).toMatchObject([{ kind: "lock", isLocked: false }]);
  });

  it("notifies about a listing that arrives already paid for", () => {
    expect(
      diff([listing({ adoptId: 7 })], [listing({ adoptId: 8, isLock: 2 })]),
    ).toMatchObject([{ kind: "lock", isLocked: true }]);
  });

  it("says nothing about a listing that arrives on hold", () => {
    expect(
      diff([listing({ adoptId: 7 })], [listing({ adoptId: 8, isLock: 1 })]),
    ).toHaveLength(0);
  });

  it("reports Starfire adoption changes as adoption notifications", () => {
    const out = diff([starfire({ status: 0 })], [starfire({ status: 1 })]);
    expect(out).toMatchObject([
      { kind: "adoption", isAdopted: true, fid: "FID.000117" },
    ]);
  });

  it("reports a Starfire listing becoming available again", () => {
    const out = diff([starfire({ status: 1 })], [starfire({ status: 0 })]);
    expect(out).toMatchObject([{ kind: "adoption", isAdopted: false }]);
  });

  it("reports a new Starfire listing that arrives adopted", () => {
    const out = diff(
      [starfire({ adoptId: 7 })],
      [starfire({ adoptId: 8, status: 1 })],
    );
    expect(out).toMatchObject([{ kind: "adoption", isAdopted: true }]);
  });

  it("says nothing about a new Starfire listing that arrives available", () => {
    expect(
      diff([starfire({ adoptId: 7 })], [starfire({ adoptId: 8, status: 0 })]),
    ).toHaveLength(0);
  });

  it("does not read Starfire's isLock field as a lock change", () => {
    expect(
      diff(
        [starfire({ status: 0, isLock: 0 })],
        [starfire({ status: 0, isLock: 2 })],
      ),
    ).toHaveLength(0);
  });

  it("says nothing when the price is the same", () => {
    expect(diff([listing()], [listing()])).toHaveLength(0);
  });

  it("ignores allcost and earnest — only the price on the card counts", () => {
    const out = diff(
      [listing({ allcost: 33000, earnest: 6600 })],
      [listing({ allcost: 40000, earnest: 8000 })],
    );
    expect(out).toHaveLength(0);
  });

  it("says nothing for a row that just appeared, which has no previous price", () => {
    expect(
      diff(
        [listing({ adoptId: 99 })],
        [listing({ adoptId: 2831, nonrecurringExpense: 99999 })],
      ),
    ).toHaveLength(0);
  });

  it("says nothing when one side has no price at all (displayPrice reads it as 0)", () => {
    expect(
      diff([listing({ nonrecurringExpense: undefined })], [listing()]),
    ).toHaveLength(0);
  });
});

describe("notification persistence", () => {
  it("keeps the queue and fid across a reload", async () => {
    diff(
      [
        listing({
          fid: "FID.000117",
          isLock: 0,
          nonrecurringExpense: 30800,
        }),
      ],
      [
        listing({
          fid: "FID.000117",
          isLock: 2,
          nonrecurringExpense: 33000,
        }),
      ],
    );
    vi.resetModules();
    const reloaded = await import("./notificationStore");
    expect(reloaded.getNotifications()).toMatchObject([
      { kind: "lock", isLocked: true, fid: "FID.000117" },
      { kind: "price", from: 30800, to: 33000, fid: "FID.000117" },
    ]);
  });

  it("keeps a Starfire adoption notification with its fid across a reload", async () => {
    diff([starfire({ status: 0 })], [starfire({ status: 1 })]);
    vi.resetModules();
    const reloaded = await import("./notificationStore");
    expect(reloaded.getNotifications()).toMatchObject([
      { kind: "adoption", isAdopted: true, fid: "FID.000117" },
    ]);
  });

  it("continues uid numbering after a reload", async () => {
    diff([listing({ isLock: 0 })], [listing({ isLock: 2 })]);
    vi.resetModules();
    const reloaded = await import("./notificationStore");
    reloaded.notifyListingChanges(
      [listing({ isLock: 0 })],
      [listing({ isLock: 2 })],
    );
    expect(reloaded.getNotifications().map((n) => n.uid)).toEqual([1, 2]);
  });

  it("removes the stored copy when a notification is dismissed", async () => {
    const out = diff([listing({ isLock: 0 })], [listing({ isLock: 2 })]);
    mod.removeNotification(out[0].uid);
    vi.resetModules();
    const reloaded = await import("./notificationStore");
    expect(reloaded.getNotifications()).toEqual([]);
  });

  it("starts empty when the stored queue is corrupt", async () => {
    sessionStorage.setItem("furmony_notifications", "{not json");
    vi.resetModules();
    const reloaded = await import("./notificationStore");
    expect(reloaded.getNotifications()).toEqual([]);
  });

  it("drops entries that are not notifications", async () => {
    sessionStorage.setItem(
      "furmony_notifications",
      JSON.stringify([
        {
          uid: 1,
          id: 2,
          name: "x",
          kind: "lock",
          isLocked: true,
        },
        { uid: 2 },
        null,
      ]),
    );
    vi.resetModules();
    const reloaded = await import("./notificationStore");
    expect(reloaded.getNotifications()).toHaveLength(1);
  });
});

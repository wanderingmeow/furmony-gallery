// src/stores/notificationStore.ts — change notifications (top-right toast stack).
import { tr } from "../i18n";
import { listingName } from "../model/translatedText";
import { createSignal } from "solid-js";
import type { AdoptListing } from "../model/types";
import { displayPrice, isCommittedLock } from "../model/domain";

export type ListingChange =
  | {
      uid: number;
      id: number;
      name: string;
      headPicture?: string;
      kind: "lock";
      isLocked: boolean;
    }
  | {
      uid: number;
      id: number;
      name: string;
      headPicture?: string;
      kind: "price";
      from: number;
      to: number;
    };

// Notifications survive the reload a service-worker update performs right after a listing diff
// lands: the cache already holds the new rows by then, so the diff cannot be replayed and a queue
// kept only in memory is gone on the next document. sessionStorage carries the queue across that
// reload without taking it into a later visit.
const QUEUE_KEY = "furmony_notifications";

function isListingChange(value: unknown): value is ListingChange {
  if (!value || typeof value !== "object") return false;
  const c = value as Record<string, unknown>;
  if (
    typeof c.uid !== "number" ||
    typeof c.id !== "number" ||
    typeof c.name !== "string"
  )
    return false;
  if (c.kind === "lock") return typeof c.isLocked === "boolean";
  if (c.kind === "price")
    return typeof c.from === "number" && typeof c.to === "number";
  return false;
}

function readQueue(): ListingChange[] {
  try {
    const raw = sessionStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isListingChange) : [];
  } catch {
    return [];
  }
}

function saveQueue(queue: ListingChange[]): void {
  try {
    sessionStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // Private mode or a full quota: the queue on screen stays usable either way.
  }
}

const restored = readQueue();
let notifUid = restored.reduce((max, n) => Math.max(max, n.uid), 0);
const [notifications, setNotifications] =
  createSignal<ListingChange[]>(restored);

function setQueue(next: ListingChange[]): void {
  setNotifications(next);
  saveQueue(next);
}

export function getNotifications(): ListingChange[] {
  return notifications();
}

export function enqueueChanges(changes: ListingChange[]): void {
  if (changes.length === 0) return;
  setQueue([...notifications(), ...changes]);
}

export function removeNotification(uid: number): void {
  setQueue(notifications().filter((n) => n.uid !== uid));
}

function nextUid(): number {
  notifUid += 1;
  return notifUid;
}

// This reports two changes: the paid lock (isCommittedLock) and the price on the card
// (displayPrice). A hold (isLock 1) is left out on purpose. The site reserves a listing for 10
// minutes, and most of those reservations end without payment. No other field is checked, because
// the card only shows displayPrice.
export function notifyListingChanges(
  oldRows: AdoptListing[],
  newRows: AdoptListing[],
): void {
  if (!oldRows || oldRows.length === 0) return;
  const oldDict = new Map(oldRows.map((l) => [l.adoptId, l]));
  const changes: ListingChange[] = [];
  for (const item of newRows) {
    const name = listingName(item) ?? tr("common.unknown");
    const old = oldDict.get(item.adoptId);
    if (old && isCommittedLock(old) !== isCommittedLock(item)) {
      changes.push({
        uid: nextUid(),
        id: item.adoptId,
        name,
        headPicture: item.adoptHeadPicture,
        kind: "lock",
        isLocked: isCommittedLock(item),
      });
    } else if (!old && isCommittedLock(item)) {
      // a listing that arrives already paid for is worth reporting: it is easy to miss a lock
      changes.push({
        uid: nextUid(),
        id: item.adoptId,
        name,
        headPicture: item.adoptHeadPicture,
        kind: "lock",
        isLocked: true,
      });
    }
    if (old) {
      const from = displayPrice(old);
      const to = displayPrice(item);
      // Any change counts, in either direction: across the 1020 rows shared by the 2026-09-02
      // and 2026-11-06 snapshots the price never moved once, so a threshold would filter
      // nothing while swallowing small step-ups.
      // displayPrice() reads a missing value as 0, hence the > 0 guard.
      if (from > 0 && to > 0 && from !== to) {
        changes.push({
          uid: nextUid(),
          id: item.adoptId,
          name,
          headPicture: item.adoptHeadPicture,
          kind: "price",
          from,
          to,
        });
      }
    }
  }
  enqueueChanges(changes);
}

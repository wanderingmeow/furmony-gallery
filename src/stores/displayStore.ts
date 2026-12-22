// Display settings: how the page draws, not what the reader is looking for - that is
// filterStore's job, and changing one should not change the other. localStorage keeps
// each choice across reloads.
import { batch, createSignal, untrack } from "solid-js";
import { PRICE_MODES, type PriceMode } from "../model/domain";

const DISPLAY_KEY = "price_display";
const RELATED_KEY = "related_only_unlocked";
const SEMANTIC_KEY = "semantic_search";
const REBELLION_KEY = "rebellion_mode";
const REBELLION_UNLOCKED_KEY = "rebellion_unlocked";
/** The display the page starts in. */
export const DEFAULT_PRICE_MODE: PriceMode = "once";

/** The price displays a shelf can offer. Starfire's shop has no installment plan, so that mode
 *  is left out while rebellion mode is on. */
export function priceModesFor(rebellion: boolean): readonly PriceMode[] {
  return rebellion
    ? PRICE_MODES.filter((mode) => mode !== "installment")
    : PRICE_MODES;
}

/** The three methods readMode needs, so a test can pass a Map instead of localStorage. */
export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Reads the stored mode. A storage that throws (private mode blocks localStorage) is
 *  the caller's problem to catch; this only handles the key. */
export function readMode(store: StorageLike): PriceMode {
  const raw = store.getItem(DISPLAY_KEY);
  // Only a value from PRICE_MODES passes. This catches a hand-edited localStorage and
  // a mode that a later version adds.
  return PRICE_MODES.includes(raw as PriceMode)
    ? (raw as PriceMode)
    : DEFAULT_PRICE_MODE;
}

/** Only "1" reads as on, so a hand-edited value cannot switch a view on by accident. */
export function readFlag(store: StorageLike, key: string): boolean {
  return store.getItem(key) === "1";
}

function initial(): PriceMode {
  try {
    return readMode(localStorage);
  } catch {
    return DEFAULT_PRICE_MODE;
  }
}

const initialPrice = initial();
const [priceMode, setPriceModeSignal] = createSignal<PriceMode>(initialPrice);

export { priceMode };

export function setPriceMode(mode: PriceMode): void {
  setPriceModeSignal(mode);
  try {
    localStorage.setItem(DISPLAY_KEY, mode);
  } catch {
    /* when the write fails, the next load starts from the default */
  }
}

function clampPriceMode(rebellion: boolean, current: PriceMode): void {
  if (!priceModesFor(rebellion).includes(current))
    setPriceMode(DEFAULT_PRICE_MODE);
}

function readFlagAt(key: string): boolean {
  try {
    return readFlag(localStorage, key);
  } catch {
    return false;
  }
}

const [relatedOnlyUnlocked, setRelatedOnlyUnlockedSignal] = createSignal(
  readFlagAt(RELATED_KEY),
);

export { relatedOnlyUnlocked };

export function setRelatedOnlyUnlocked(on: boolean): void {
  setRelatedOnlyUnlockedSignal(on);
  try {
    // Off removes the key instead of storing "0", so the default state leaves nothing behind
    if (on) localStorage.setItem(RELATED_KEY, "1");
    else localStorage.removeItem(RELATED_KEY);
  } catch {
    /* when the write fails, the next load starts from the default */
  }
}

const [semanticSearch, setSemanticSearchSignal] = createSignal(
  readFlagAt(SEMANTIC_KEY),
);

export { semanticSearch };

/** Off by default: a reader who has never seen the enhanced search should not have their typed
 *  text sent anywhere before they ask for it. */
export function setSemanticSearch(on: boolean): void {
  setSemanticSearchSignal(on);
  try {
    if (on) localStorage.setItem(SEMANTIC_KEY, "1");
    else localStorage.removeItem(SEMANTIC_KEY);
  } catch {
    /* when the write fails, the next load starts from the default */
  }
}

function queryAsksForRebel(): boolean {
  if (typeof location === "undefined") return false;
  return new URLSearchParams(location.search).has("rebel");
}

function rebelQueryUrl(
  pathname: string,
  search: string,
  hash: string,
  on: boolean,
): string {
  const params = new URLSearchParams(search);
  if (on) params.set("rebel", "");
  else {
    if (!params.has("rebel")) return `${pathname}${search}${hash}`;
    params.delete("rebel");
  }
  const qs = params.toString().replace(/(^|&)rebel=($|&)/, "$1rebel$2");
  return `${pathname}${qs ? `?${qs}` : ""}${hash}`;
}

/** Put `?rebel` in the address bar while the mode is on, and take it out when it is off. Other
 *  query parameters survive, and the router's history state is kept. */
export function syncRebelQuery(on: boolean): void {
  if (typeof location === "undefined" || typeof history === "undefined") return;
  const current = `${location.pathname}${location.search}${location.hash}`;
  const next = rebelQueryUrl(
    location.pathname,
    location.search,
    location.hash,
    on,
  );
  if (next !== current) history.replaceState(history.state, "", next);
}

const askedByQuery = queryAsksForRebel();
const initialRebellion = readFlagAt(REBELLION_KEY) || askedByQuery;
const initialUnlocked =
  readFlagAt(REBELLION_UNLOCKED_KEY) || askedByQuery || initialRebellion;
const [rebellionMode, setRebellionModeSignal] = createSignal(initialRebellion);
const [rebellionUnlocked, setRebellionUnlockedSignal] =
  createSignal(initialUnlocked);

function markUnlocked(): void {
  setRebellionUnlockedSignal(true);
  try {
    localStorage.setItem(REBELLION_UNLOCKED_KEY, "1");
  } catch {
    /* when the write fails, the unlock still lives for this visit */
  }
}

if (initialUnlocked && !readFlagAt(REBELLION_UNLOCKED_KEY)) markUnlocked();
if (initialRebellion && !readFlagAt(REBELLION_KEY)) {
  try {
    localStorage.setItem(REBELLION_KEY, "1");
  } catch {
    /* when the write fails, the mode still lives for this visit */
  }
}

// An installment mode stored before the switch cannot carry into a shelf that has no plan.
clampPriceMode(initialRebellion, initialPrice);

export { rebellionMode, rebellionUnlocked };

/** Off by default: the shelf is the studio's own unless the reader turns the mode on. */
export function setRebellionMode(on: boolean): void {
  // Signal writes trigger effects synchronously, so the URL has to change in the same batch:
  // otherwise the sync hook reads the old `?rebel` and turns the mode back on.
  batch(() => {
    clampPriceMode(on, priceMode());
    setRebellionModeSignal(on);
    if (on) markUnlocked();
    try {
      if (on) localStorage.setItem(REBELLION_KEY, "1");
      else localStorage.removeItem(REBELLION_KEY);
    } catch {
      /* when the write fails, the next load starts from the default */
    }
    syncRebelQuery(on);
  });
}

/** Read the current address: if it carries `rebel`, the mode turns on; otherwise the address
 *  reflects the mode that is already on. */
export function applyRebelQuery(): void {
  if (queryAsksForRebel() && !rebellionMode()) {
    setRebellionMode(true);
    return;
  }
  syncRebelQuery(rebellionMode());
}

// Keep the address bar in step with the mode from the first paint, so a shared Starfire detail
// link opens on the Starfire shelf instead of the Furmony one.
untrack(() => applyRebelQuery());

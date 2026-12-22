// src/stores/debutsStore.ts - the debuts the build step left in `public/debuts.json` for Furmony,
// and the factory/showcase photos fetched asynchronously from Starfire's shop API for rebellion
// mode. Both arrive the same way: a signal the screen reads, and a load that never blocks it.
//
// A file or list that does not answer costs the reader the debut pictures and nothing else: the
// detail opens without them, and the strip under the picture holds its own art.
import { createSignal } from "solid-js";
import { parseDebuts, type Debut } from "../data/debuts";
import { fetchStarfireDebuts } from "../data/starfireDebuts";
import { rebellionMode } from "./displayStore";
import { listings } from "./listingsStore";

const EMPTY_DEBUTS = new Map<number, Debut>();
const [debutsBase, setDebutsBase] =
  createSignal<Map<number, Debut>>(EMPTY_DEBUTS);
const [starfireDebuts, setStarfireDebuts] =
  createSignal<Map<number, Debut>>(EMPTY_DEBUTS);

/** Each shelf keeps its own albums: Furmony's from debuts.json, Starfire's from the shop API. */
export const debuts = () => (rebellionMode() ? starfireDebuts() : debutsBase());

/** Whether this listing has an album of photos. Both shelves keep the same rule: the filter and
 *  the reading of `Adopted` (on Furmony only) read this. */
export const hasDebutAlbum = (id: number): boolean =>
  (debuts().get(id)?.pictures.length ?? 0) > 0;

let loadToken = 0;
let activeController: AbortController | null = null;

async function loadFurmonyDebuts(
  token: number,
  signal: AbortSignal,
): Promise<void> {
  try {
    // BASE_URL is the configured sub-path WITHOUT a trailing slash (base: '/furmony-gallery'),
    // so add one: public/debuts.json is served at <base>/debuts.json.
    const base = import.meta.env.BASE_URL.replace(/\/+$/, "") + "/";
    const res = await fetch(`${base}debuts.json`, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} fetching debuts.json`);
    const parsed = parseDebuts(await res.json());
    if (token === loadToken) setDebutsBase(parsed);
  } catch (err) {
    if (signal.aborted) return;
    console.error("[debuts] load failed", err);
    if (token === loadToken) setDebutsBase(EMPTY_DEBUTS);
  }
}

async function loadStarfireDebuts(
  token: number,
  signal: AbortSignal,
): Promise<void> {
  try {
    const mapped = await fetchStarfireDebuts(listings(), signal);
    if (token === loadToken) setStarfireDebuts(mapped);
  } catch (err) {
    if (signal.aborted) return;
    console.error("[starfire debuts] load failed", err);
    if (token === loadToken) setStarfireDebuts(EMPTY_DEBUTS);
  }
}

/** Load the debut pictures for the shelf the reader is on. The latest call wins, and it aborts
 *  any request the previous call left in flight. */
export async function loadDebuts(): Promise<void> {
  activeController?.abort();
  const controller = new AbortController();
  activeController = controller;
  const token = ++loadToken;
  try {
    if (rebellionMode()) await loadStarfireDebuts(token, controller.signal);
    else await loadFurmonyDebuts(token, controller.signal);
  } finally {
    if (activeController === controller) activeController = null;
  }
}

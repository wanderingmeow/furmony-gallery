// Runtime fetch of the hand-collected accounts.
//
// They are not part of the API: `npm run socials` writes `public/socials.json`, the repository does
// not hold that file, and the app fetches it once at init. A failed load leaves the accounts empty,
// so search stops matching owner names and the detail section stays hidden.
import { createSignal } from "solid-js";
import {
  parseSocials,
  toSearchMap,
  type SocialEntry,
  type SocialSearchEntry,
} from "../data/socials";
import { rebellionMode } from "./displayStore";

const EMPTY_SOCIALS = new Map<number, SocialEntry>();
const EMPTY_SEARCH = new Map<number, SocialSearchEntry>();
const [socialsBase, setSocialsBase] =
  createSignal<Map<number, SocialEntry>>(EMPTY_SOCIALS);
const [socialSearchBase, setSocialSearchBase] =
  createSignal<Map<number, SocialSearchEntry>>(EMPTY_SEARCH);

// The owner accounts belong to Furmony's shelf, so rebellion mode hides them rather than
// attaching a Furmony account to a Starfire listing that happens to share an id.
export const socials = () => (rebellionMode() ? EMPTY_SOCIALS : socialsBase());
export const socialSearch = () =>
  rebellionMode() ? EMPTY_SEARCH : socialSearchBase();

export async function loadSocials(): Promise<void> {
  try {
    // BASE_URL is the configured sub-path WITHOUT a trailing slash (base: '/furmony-gallery'),
    // so add one: public/socials.json is served at <base>/socials.json.
    const base = import.meta.env.BASE_URL.replace(/\/+$/, "") + "/";
    const res = await fetch(`${base}socials.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status} fetching socials.json`);
    const data: unknown = await res.json();
    const entries = parseSocials(data);
    setSocialsBase(entries);
    setSocialSearchBase(toSearchMap(entries));
  } catch (err) {
    console.error("[socials] load failed", err);
    setSocialsBase(new Map());
    setSocialSearchBase(new Map());
  }
}

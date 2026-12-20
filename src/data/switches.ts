// src/data/switches.ts - the two things switched off while the studio's site cannot be reached.
// Each is a plain boolean: flip it and the feature comes back. Nothing else changes.

/**
 * Where the two lists come from. `true` reads the mac-mini funnel (`/listings` and `/series`),
 * which serves the cached shelf; `false` puts the addresses back on the studio's own host
 * (apo.furmony.com).
 */
export const LISTINGS_FROM_MINI = true;

/**
 * The 「前往官网」 button at the foot of the detail sheet. Hidden while the studio's site is
 * unreachable; flip it to bring the link back.
 */
export const SHOW_OFFICIAL_LINK = false;

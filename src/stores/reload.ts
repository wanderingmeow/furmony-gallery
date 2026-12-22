// src/stores/reload.ts — one entry for loading the shelf and the debut pictures that go with it.
import { rebellionMode } from "./displayStore";
import { loadData } from "./listingsStore";
import { loadDebuts } from "./debutsStore";

/** Load the shelf and its debut pictures. Furmony's debuts.json starts beside the list request;
 *  Starfire's factory photos wait for the listings they map onto. Retry and mode switches both
 *  use this, so the two loads cannot drift apart. */
export function loadListingsAndDebuts(): void {
  if (!rebellionMode()) void loadDebuts();
  void loadData()
    .catch((err) => {
      console.error("[reload] loadData failed", err);
    })
    .finally(() => {
      if (rebellionMode()) void loadDebuts();
    });
}

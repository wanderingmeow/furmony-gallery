// The composition root: the one file that imports every store and starts them in the order the app
// needs. A component takes the store it uses from `stores/<name>`, and nothing here is exported
// for a component to import, so a test mocks only what the component under test uses.

import { createEffect, createRoot, on } from "solid-js";
import { linkSort, loadFilters } from "./stores/filterStore";
import { sortFromQuery } from "./model/filter";
import { loadSession } from "./stores/sessionStore";
import { loadPush } from "./stores/pushStore";
import { loadWishlist } from "./stores/wishlistStore";
import { loadData, listings } from "./stores/listingsStore";
import { loadSocials } from "./stores/socialsStore";
import { loadListingsAndDebuts } from "./stores/reload";
import { probeAvif } from "./data/image";
import { providerForMode, providerHasLanguages } from "./data/listingProviders";
import { rememberWords } from "./model/translatedText";
import { applyDocumentLocale, requestedLocale } from "./i18n";
import { rebellionMode } from "./stores/displayStore";

export function initStore(): void {
  // First, because the answer comes a task later and every address written after it can then ask
  // Bilibili for the smaller format.
  probeAvif();
  applyDocumentLocale();
  loadSession();
  loadWishlist();
  loadFilters();
  // An address may ask for an order, and that ask outranks what the reader left: a notification that
  // names three new listings would open a list ordered by price, where none of the three is near the
  // top.
  const asked = sortFromQuery(new URLSearchParams(location.search).get("sort"));
  if (asked) linkSort(asked);
  loadListingsAndDebuts();
  loadSocials();
  // Last: it reads the language the stores above settled on, and sends nothing before then.
  loadPush();

  // The shelf writes its words in the language the request asked for, so a new language means
  // asking again. `defer` keeps the load above as the only one at startup, and the root is here
  // because `Shell` starts this from a `.then`, where no owner is left to hold the effect.
  createRoot(() => {
    createEffect(
      on(
        requestedLocale,
        () => {
          const provider = providerForMode(rebellionMode());
          if (providerHasLanguages(provider)) {
            void loadData();
          } else {
            rememberWords(listings(), requestedLocale());
          }
        },
        { defer: true },
      ),
    );
    createEffect(
      on(
        rebellionMode,
        () => {
          loadWishlist();
          loadListingsAndDebuts();
        },
        { defer: true },
      ),
    );
  });
}

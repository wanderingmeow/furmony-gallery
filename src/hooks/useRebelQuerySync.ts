// src/hooks/useRebelQuerySync.ts — keep `?rebel` in the address bar while the Starfire shelf is
// open, and let a shared detail link carry it. The router's location updates before its history
// write, so the sync waits for `useIsRouting` to fall before touching the URL.
import { createEffect, on } from "solid-js";
import { useIsRouting, useLocation } from "@solidjs/router";
import { applyRebelQuery, rebellionMode } from "../stores/displayStore";

export function useRebelQuerySync(): void {
  const location = useLocation();
  const isRouting = useIsRouting();
  createEffect(
    on(
      [
        () => location.pathname,
        () => location.search,
        () => location.hash,
        isRouting,
        rebellionMode,
      ],
      () => {
        if (isRouting()) return;
        applyRebelQuery();
      },
    ),
  );
}

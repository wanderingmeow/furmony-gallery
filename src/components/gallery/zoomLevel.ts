import { createMachine } from "@solid-primitives/state-machine";
import { createEffect, on, untrack, type Accessor } from "solid-js";

type Level = {
  /** The picture fits the screen, where a tap closes and a sideways drag turns the page. */
  fitted: { value: null; to: "fitted" | "zoomed" };
  /** Panzoom owns the gestures. */
  zoomed: { value: null; to: "fitted" };
};

/** Panzoom keeps the scale; this machine names the two ways its gestures is read. */
export function createZoomLevel(fitted: Accessor<boolean>) {
  const machine = createMachine<Level>({
    initial: untrack(fitted) ? "fitted" : "zoomed",
    states: {
      fitted: () => null,
      zoomed: () => null,
    },
  });
  const to = machine.to as unknown as {
    fitted: () => void;
    zoomed: () => void;
  };

  createEffect(
    on(fitted, (up) => {
      if (up && machine().type !== "fitted") to.fitted();
      else if (!up && machine().type !== "zoomed") to.zoomed();
    }),
  );

  return {
    state: () => machine().type,
    fitted: (): boolean => machine().type === "fitted",
  };
}

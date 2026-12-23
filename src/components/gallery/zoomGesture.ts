import { createMachine } from "@solid-primitives/state-machine";
import { createEffect, on, untrack, type Accessor } from "solid-js";

type Gesture = {
  /** No page turn is running. A finger may start one. */
  idle: { value: null; to: "idle" | "interactive" };
  /** The finger is carrying the card. */
  interactive: { value: null; to: "idle" | "settling" };
  /** The card is finishing its turn. A tap here belongs to the tap gate. */
  settling: { value: null; to: "idle" };
};

type Swipe = {
  moving: Accessor<boolean>;
  sliding: Accessor<boolean>;
  holding: Accessor<boolean>;
  onPointerDown: (e: PointerEvent) => void;
  onPointerMove: (e: PointerEvent) => void;
  onPointerUp: (e: PointerEvent) => void;
  cancel: () => void;
};

/** Keeps the page turn away from a tap that lands while the last turn is still sliding. */
export function createZoomGesture(swipe: Swipe) {
  const machine = createMachine<Gesture>({
    initial: untrack(swipe.sliding)
      ? "settling"
      : untrack(swipe.moving)
        ? "interactive"
        : "idle",
    states: {
      idle: () => null,
      interactive: () => null,
      settling: () => null,
    },
  });
  const to = machine.to as unknown as {
    idle: () => void;
    interactive: () => void;
    settling: () => void;
  };

  const sync = (moving: boolean, sliding: boolean): void => {
    const mode = machine().type;
    if (sliding) {
      if (mode !== "settling") to.settling();
      return;
    }
    if (moving) {
      if (mode !== "interactive") to.interactive();
      return;
    }
    if (mode !== "idle") to.idle();
  };

  createEffect(
    on([swipe.moving, swipe.sliding], ([moving, sliding]) => {
      sync(moving, sliding);
    }),
  );

  const mode = (): keyof Gesture => machine().type;

  return {
    mode,
    /** A finger that arrives during a slide does not start another turn. */
    press(e: PointerEvent): boolean {
      if (mode() === "settling") return false;
      if (swipe.holding()) swipe.cancel();
      swipe.onPointerDown(e);
      return true;
    },
    move(e: PointerEvent): boolean {
      const began = swipe.moving();
      swipe.onPointerMove(e);
      return began || swipe.moving();
    },
    release(e: PointerEvent): void {
      swipe.onPointerUp(e);
    },
    cancel(): void {
      swipe.cancel();
    },
  };
}

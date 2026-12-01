import { createMachine } from "@solid-primitives/state-machine";
import { createEffect, on, untrack, type Accessor } from "solid-js";
import type { DebutVideo } from "../../data/debuts";
import type { SquareKind } from "./slots";

type View = {
  /** The square shows a picture. */
  picture: { value: null; to: "picture" | "cover" | "player" | "mark" };
  /** The clip's cover stands in for the picture. */
  cover: { value: null; to: "picture" | "cover" | "player" | "mark" };
  /** The clip's frame is on screen and belongs to the player. */
  player: { value: null; to: "picture" | "cover" | "player" | "mark" };
  /** The square has no picture to show. */
  mark: { value: null; to: "picture" | "cover" | "player" | "mark" };
};

/** The square under the finger keeps its kind until the turn ends. */
export function createZoomView(options: {
  clip: Accessor<DebutVideo | undefined>;
  marked: Accessor<boolean>;
  player: Accessor<boolean>;
}) {
  const start = untrack(() =>
    options.clip()
      ? options.player()
        ? "player"
        : "cover"
      : options.marked()
        ? "mark"
        : "picture",
  ) as keyof View;
  const machine = createMachine<View>({
    initial: start,
    states: {
      picture: () => null,
      cover: () => null,
      player: () => null,
      mark: () => null,
    },
  });
  const to = machine.to as unknown as Record<keyof View, () => void>;

  createEffect(
    on(
      [options.clip, options.marked, options.player],
      ([clip, marked, player]) => {
        if (clip) (player ? to.player : to.cover)();
        else if (marked) to.mark();
        else to.picture();
      },
    ),
  );

  const state = (): keyof View => machine().type;
  const content = (): SquareKind => {
    const here = state();
    if (here === "cover" || here === "player") return "clip";
    return here;
  };

  return {
    content,
    playerUp: (): boolean => state() === "player",
    /** A cover behaves like a picture. A drawn frame belongs to the player. */
    still: (): boolean => state() !== "mark" && state() !== "player",
  };
}

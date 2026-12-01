import { EASE, prefersReducedMotion } from "../../draw/anim";
import { SETTLE_MS } from "./swipeMath";
import type { SwipeBox, SwipeMotion, SwipeState } from "./swipeTypes";

/** The animations that carry the card and the height between two squares. */
export function createSwipeMotion(
  state: SwipeState,
  box: SwipeBox,
  held: () => boolean,
): SwipeMotion {
  let run: Animation | null = null;
  let runSize: Animation | null = null;
  let net: ReturnType<typeof setTimeout> | null = null;
  let landedHeight = 0;
  let anchor = 0;

  const stopAnimations = (): number => {
    if (net !== null) {
      clearTimeout(net);
      net = null;
    }
    const now = run;
    const size = runSize;
    run = null;
    runSize = null;
    const at = now === null ? 0 : state.standing();
    now?.cancel();
    size?.cancel();
    return at;
  };

  const grab = (): void => {
    state.setReturning(false);
    const at = stopAnimations();
    state.setSliding(false);
    anchor = at;
    state.setOffset(at);
    if (at === 0) {
      state.setCarried(null);
      return;
    }
    const sign: 1 | -1 = at > 0 ? -1 : 1;
    const back = box.index() - sign;
    state.setCarried(
      back < 0 || back >= box.count()
        ? null
        : { at: box.index(), from: back, sign },
    );
  };

  const land = (): void => {
    stopAnimations();
    box.onLand?.(landedHeight);
    landedHeight = 0;
    state.setSliding(false);
    anchor = 0;
    state.setOffset(0);
    state.setCarried(null);
    // The card stands on its own square before the return stops being announced. Clearing the
    // announcement first would hand the box back to the square riding in for one frame.
    state.setReturning(false);
  };

  const settle = (steps: number): void => {
    if (net !== null) {
      clearTimeout(net);
      net = null;
    }
    const at = state.standing();
    state.setMoving(false);
    if (!at && !steps) {
      land();
      return;
    }
    const pair = box.heights?.();
    const destination =
      box.destination?.(steps) ??
      (pair ? (steps === 0 ? pair.from : pair.to) : null);
    if (destination !== null) {
      landedHeight = destination;
      box.onSettle?.(destination);
    }
    if (prefersReducedMotion()) {
      land();
      return;
    }
    state.setSliding(true);
    const timing = {
      duration: SETTLE_MS,
      easing: EASE,
      fill: "forwards" as const,
    };
    state.setOffset(at);
    run = state
      .track()!
      .animate(
        [
          { transform: `translateX(${at}px)` },
          { transform: `translateX(${steps * state.step()}px)` },
        ],
        timing,
      );
    const tall = box.sized?.();
    if (pair && tall) {
      const opened = pair.from + (pair.to - pair.from) * state.progressAt(at);
      const stops = destination ?? (steps === 0 ? pair.from : pair.to);
      runSize = tall.animate(
        [{ height: `${opened}px` }, { height: `${stops}px` }],
        timing,
      );
    }
    void run.finished.then(land, () => {});
    // An animation that gets cancelled reports an error. A rebuilt card can stop reporting at all.
    // The clock still hands the card over after the slide.
    net = setTimeout(() => {
      net = null;
      if (!held()) land();
    }, SETTLE_MS + 250);
  };

  return {
    grab,
    land,
    settle,
    anchor: () => anchor,
    moveAnchor: (delta) => {
      anchor += delta;
    },
  };
}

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

  const clearNet = (): void => {
    if (net !== null) {
      clearTimeout(net);
      net = null;
    }
  };

  const startTransform = (
    at: number,
    steps: number,
    timing: KeyframeAnimationOptions,
  ): Animation =>
    state
      .track()!
      .animate(
        [
          { transform: `translateX(${at}px)` },
          { transform: `translateX(${steps * state.step()}px)` },
        ],
        timing,
      );

  const startHeight = (args: {
    tall: HTMLElement;
    pair: { from: number; to: number };
    at: number;
    steps: number;
    destination: number | null;
    timing: KeyframeAnimationOptions;
  }): Animation => {
    const opened =
      args.pair.from +
      (args.pair.to - args.pair.from) * state.progressAt(args.at);
    const stops =
      args.destination ?? (args.steps === 0 ? args.pair.from : args.pair.to);
    return args.tall.animate(
      [{ height: `${opened}px` }, { height: `${stops}px` }],
      args.timing,
    );
  };

  const destinationFor = (
    steps: number,
    pair: { from: number; to: number } | null | undefined,
  ): number | null =>
    box.destination?.(steps) ??
    (pair ? (steps === 0 ? pair.from : pair.to) : null);

  const applyDestination = (destination: number | null): void => {
    if (destination === null) return;
    landedHeight = destination;
    box.onSettle?.(destination);
  };

  const scheduleLand = (): void => {
    net = setTimeout(() => {
      net = null;
      if (!held()) land();
    }, SETTLE_MS + 250);
  };

  const settle = (steps: number): void => {
    clearNet();
    const at = state.standing();
    state.setMoving(false);
    if (!at && !steps) {
      land();
      return;
    }
    const pair = box.heights?.();
    const destination = destinationFor(steps, pair);
    applyDestination(destination);
    if (prefersReducedMotion()) {
      land();
      return;
    }
    state.setSliding(true);
    const timing: KeyframeAnimationOptions = {
      duration: SETTLE_MS,
      easing: EASE,
      fill: "forwards",
    };
    state.setOffset(at);
    run = startTransform(at, steps, timing);
    const tall = box.sized?.();
    if (pair && tall) {
      runSize = startHeight({ tall, pair, at, steps, destination, timing });
    }
    void run.finished.then(land, () => {});
    // An animation that gets cancelled reports an error. A rebuilt card can stop reporting at all.
    // The clock still hands the card over after the slide.
    scheduleLand();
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

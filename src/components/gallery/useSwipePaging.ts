// The finger that carries one square off and another on. The maths, the listener, the animation,
// and the decision live apart; this hook joins them for the card and the viewer.
import { createSwipeCarry } from "./swipeCarry";
import { createSwipeInput } from "./swipeInput";
import { createSwipeMotion } from "./swipeMotion";
import { RUBBER, rubber, SETTLE_MS, TURN_TRAVEL, turnsPage } from "./swipeMath";
import { createSwipeState } from "./swipeState";
import type { SwipeBox, SwipeCarry, SwipeMotion } from "./swipeTypes";

export { RUBBER, rubber, SETTLE_MS, TURN_TRAVEL, turnsPage };

export function createSwipePaging(box: SwipeBox) {
  const state = createSwipeState(box);
  const parts: { motion?: SwipeMotion; carry?: SwipeCarry } = {};

  const input = createSwipeInput(state, {
    start: () => {
      box.onGrab?.();
      parts.motion!.grab();
    },
    move: (x, y) => parts.carry!.move(x, y),
    end: (cancelled) => {
      if (!input.sampleCount()) return;
      if (cancelled) {
        input.clearSamples();
        parts.motion!.settle(0);
        return;
      }
      parts.carry!.decide();
    },
  });
  const motion = createSwipeMotion(state, box, input.holding);
  const carry = createSwipeCarry(state, box, input, motion);
  parts.motion = motion;
  parts.carry = carry;

  return {
    beside: state.beside,
    live: state.live,
    gap: box.gap,
    holding: input.holding,
    cancel: input.cancel,
    watch: state.watch,
    onPointerDown: input.handlers.onPointerDown,
    onPointerMove: input.handlers.onPointerMove,
    onPointerUp: input.handlers.onPointerUp,
    onPointerCancel: input.handlers.onPointerCancel,
    origin: state.origin,
    returning: state.returning,
    offset: state.offset,
    progress: () => state.progressAt(state.offset()),
    aside: state.target,
    moving: state.moving,
    sliding: state.sliding,
    /** A card is in hand or on its way, so nothing new should be asked to draw. */
    held: (): boolean => state.moving() || state.sliding(),
  };
}

import { rubber, turnsPage } from "./swipeMath";
import type {
  SwipeBox,
  SwipeCarry,
  SwipeInput,
  SwipeMotion,
  SwipeState,
} from "./swipeTypes";

/** How the finger moves the pair, hands it over, and chooses where the card stops. */
export function createSwipeCarry(
  state: SwipeState,
  box: SwipeBox,
  input: SwipeInput,
  motion: SwipeMotion,
): SwipeCarry {
  const neighbour = (delta: number): number | null => {
    const next = box.index() + delta;
    return next < 0 || next >= box.count() ? null : next;
  };

  const handOver = (sign: 1 | -1): boolean => {
    const pair = state.carried();
    if (pair === null || pair.sign !== sign) return false;
    const arrived = pair.at;
    const riding = arrived + sign;
    if (riding < 0 || riding >= box.count()) return false;
    state.setCarried({ at: riding, from: arrived, sign });
    box.onGrab?.();
    input.shiftSamples(sign * state.step());
    motion.moveAnchor(sign * state.step());
    if (arrived !== box.index()) box.onTurn(arrived);
    return true;
  };

  const move = (x: number, y: number): void => {
    const { dx, dy } = input.delta(x, y);
    // A move that turns out to be vertical belongs to the page under the box. The browser has the
    // answer already: the box asks for `pan-y`.
    if (input.axisOf(dx, dy) !== "x") return;
    const sign = input.direction(x);
    if (state.carried() === null) {
      const to = neighbour(sign);
      // Past the end the strip gave way and the card stands where the band left it. The square taken
      // from the other side starts from here, so a reversal answers the finger at once.
      const stood = motion.anchor() + rubber(dx);
      if (to === null) {
        state.setOffset(stood);
        state.setMoving(true);
        input.sample(stood);
        return;
      }
      if (state.offset() !== 0) motion.moveAnchor(stood - dx);
      state.setCarried({ at: to, from: box.index(), sign });
    }
    let at = motion.anchor() + dx;
    const turningBack = state.carried();
    if (turningBack !== null && turningBack.sign !== sign && sign * at < 0) {
      const other = box.index() + sign;
      if (other >= 0 && other < box.count()) {
        state.setCarried({ at: other, from: box.index(), sign });
        input.clearSamples(at);
      } else {
        at = -sign * rubber(-sign * at);
      }
    }
    while (sign * at <= -state.step() && handOver(sign))
      at = motion.anchor() + dx;
    const pair = state.carried();
    if (pair !== null && pair.sign === sign && sign * at <= -state.step()) {
      at = -sign * (state.step() + rubber(-sign * at - state.step()));
    }
    state.setOffset(at);
    state.setMoving(true);
    input.sample(at);
  };

  const decide = (): void => {
    const at = state.offset();
    const speed = input.velocity();
    input.clearSamples();
    const pair = state.carried();
    if (pair === null) {
      motion.settle(0);
      return;
    }
    // The choice uses the newest finger direction. The distance since the press still points the old
    // way after a finger reverses past the end of the strip.
    const forward = input.directionLast() === pair.sign;
    const stops =
      forward && turnsPage(at, box.width(), speed) ? pair.at : pair.from;
    state.setReturning(stops === pair.from);
    if (stops !== box.index()) box.onTurn(stops);
    motion.settle(stops === pair.at ? -pair.sign : 0);
  };

  return { move, decide };
}

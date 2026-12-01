import { createAxisLock } from "../../draw/axisLock";
import { flingVelocity, MAX_SAMPLES, type Sample } from "../../draw/fling";
import type { SwipeInput, SwipeState } from "./swipeTypes";

/** The finger, its samples, and the listeners that answer it. */
export function createSwipeInput(
  state: SwipeState,
  actions: {
    start: () => void;
    move: (x: number, y: number) => void;
    end: (cancelled: boolean) => void;
  },
): SwipeInput {
  let from = { x: 0, y: 0 };
  let dir: 1 | -1 = 1;
  let lastX = 0;
  let held: number | null = null;
  let samples: Sample[] = [];
  const axis = createAxisLock();

  const onSlide = (event: TouchEvent): void => {
    const touch = event.touches[0];
    if (!samples.length || event.touches.length > 1 || !touch) return;
    if (axis.of(touch.clientX - from.x, touch.clientY - from.y) === "x") {
      event.preventDefault();
      event.stopPropagation();
    }
  };
  const claim = (): void => {
    state.track()?.addEventListener("touchmove", onSlide, {
      passive: false,
      capture: state.capture(),
    });
    window.addEventListener("pointerup", onRelease);
    window.addEventListener("pointercancel", onCancel);
  };
  const releaseTouch = (): void => {
    state.track()?.removeEventListener("touchmove", onSlide, {
      capture: state.capture(),
    });
    window.removeEventListener("pointerup", onRelease);
    window.removeEventListener("pointercancel", onCancel);
  };
  const finish = (cancelled: boolean): void => {
    held = null;
    releaseTouch();
    actions.end(cancelled);
  };
  const onRelease = (e: PointerEvent): void => {
    if (e.pointerId === held) finish(false);
  };
  const onCancel = (e: PointerEvent): void => {
    if (e.pointerId === held) finish(true);
  };

  const input: SwipeInput = {
    handlers: {
      onPointerDown: (e) => {
        if (e.pointerType !== "touch" || held !== null) return;
        input.start(e.clientX, e.clientY, e.pointerId);
      },
      onPointerMove: (e) => input.move(e.clientX, e.clientY, e.pointerId),
      onPointerUp: onRelease,
      onPointerCancel: onCancel,
    },
    start(x, y, id) {
      held = id;
      from = { x, y };
      dir = 1;
      lastX = x;
      samples = [{ t: performance.now(), pos: 0 }];
      axis.reset();
      claim();
      actions.start();
    },
    move(x, y, id) {
      if (id !== held || !samples.length) return;
      actions.move(x, y);
    },
    end(id, cancelled) {
      if (id !== held) return;
      finish(cancelled);
    },
    cancel() {
      if (held === null) return;
      const id = held;
      state.setMoving(false);
      input.end(id, true);
    },
    holding: () => held !== null,
    delta: (x, y) => ({ dx: x - from.x, dy: y - from.y }),
    axisOf: (dx, dy) => axis.of(dx, dy),
    resetAxis: () => axis.reset(),
    direction(x) {
      const moved = x - lastX;
      lastX = x;
      if (Math.abs(moved) >= 2) dir = moved > 0 ? -1 : 1;
      return dir;
    },
    directionLast: () => dir,
    sample(pos) {
      samples.push({ t: performance.now(), pos });
      if (samples.length > MAX_SAMPLES) samples = samples.slice(-MAX_SAMPLES);
    },
    shiftSamples(delta) {
      samples = samples.map((one) => ({ t: one.t, pos: one.pos + delta }));
    },
    sampleCount: () => samples.length,
    clearSamples(pos) {
      samples = pos === undefined ? [] : [{ t: performance.now(), pos }];
    },
    velocity: () => flingVelocity(samples, performance.now()),
  };
  return input;
}

import { createMemo, createSignal } from "solid-js";
import { progressOf, sideOf } from "./swipeMath";
import type { Carried, SwipeBox, SwipeState } from "./swipeTypes";

export function createSwipeState(box: SwipeBox): SwipeState {
  const [offset, setOffset] = createSignal(0);
  const [carried, setCarried] = createSignal<Carried | null>(null);
  const [returning, setReturning] = createSignal(false);
  const [moving, setMoving] = createSignal(false);
  const [sliding, setSliding] = createSignal(false);
  let element: HTMLElement | undefined;
  let touchCapture = false;

  const standing = (): number => {
    const frame = /^matrix\(([^)]+)\)$/.exec(
      getComputedStyle(element!).transform,
    );
    const part = frame?.[1].split(",")[4];
    const px = part === undefined ? Number.NaN : Number(part);
    return Number.isFinite(px) ? px : offset();
  };
  const step = (): number => box.width() + box.gap();
  const beside = createMemo(() => {
    const pair = carried();
    return pair === null ? null : { at: pair.from, left: "0%" };
  });
  const live = createMemo(() => {
    const pair = carried();
    return pair === null ? "0" : sideOf(pair.sign, box.gap());
  });

  return {
    offset,
    setOffset,
    carried,
    setCarried,
    returning,
    setReturning,
    moving,
    setMoving,
    sliding,
    setSliding,
    step,
    standing,
    origin: () => carried()?.from ?? box.index(),
    target: () => carried()?.at ?? null,
    progressAt: (at) => {
      const pair = carried();
      return pair === null ? 0 : progressOf(at, pair, step());
    },
    track: () => element,
    capture: () => touchCapture,
    watch: (el, capture = false) => {
      element = el;
      touchCapture = capture;
    },
    beside,
    live,
  };
}

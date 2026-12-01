// src/components/gallery/usePanzoom.ts - the scale a picture stands at, and the one move the library
// cannot animate.
import {
  createEffect,
  createSignal,
  on,
  onCleanup,
  type Accessor,
} from "solid-js";
import Panzoom from "@panzoom/panzoom";
import { EASE, prefersReducedMotion } from "../../draw/anim";

/**
 * The picture's own scale, held by Panzoom and read back for the controls.
 *
 * The library writes the cursor it is given, so an empty one leaves it to the stylesheet: the
 * magnifier asks for the view to close, and the hand is a pan once the picture is bigger.
 *
 * It also keeps its numbers against the element and never reads the element back, so a new square
 * has to be handed the transform it started with.
 */
export function usePanzoom(box: {
  /** The element the library drives: both picture layers share one transform. */
  stage: Accessor<HTMLDivElement>;
  /** The element the wheel is taken on. */
  container: Accessor<HTMLDivElement>;
  min: number;
  max: number;
  /** A new square resets the transform held on the same element. */
  watch: Accessor<unknown>;
  /** Only a picture is worth standing closer to: a player and an empty square have nothing to pan.
   *  A change between them binds or releases the library. */
  on: Accessor<boolean>;
}) {
  const [scale, setScale] = createSignal(box.min);
  let pz: ReturnType<typeof Panzoom> | null = null;
  let boundStage: HTMLDivElement | undefined;
  let unbind: (() => void) | undefined;
  const release = (): void => {
    unbind?.();
    unbind = undefined;
    pz?.reset();
    pz?.destroy();
    pz = null;
    boundStage = undefined;
  };
  onCleanup(release);

  createEffect(
    on([box.watch, box.on], () => {
      const stage = box.stage();
      if (!box.on()) {
        release();
        setScale(box.min);
        return;
      }
      // A new square stands on the same element. Resetting the library keeps its listeners, so page
      // turns do not stack binding work on the frame that moves the picture.
      if (pz && boundStage === stage) {
        pz.reset();
        setScale(box.min);
        return;
      }
      release();
      const container = box.container();
      pz = Panzoom(stage, {
        container: box.container(),
        maxScale: box.max,
        minScale: box.min,
        contain: "outside",
        cursor: "",
      });
      boundStage = stage;
      // The scale is read back from the library's own change event. A fresh binding stands at the
      // fitted scale, and that event is the one that reports a different number.
      const wheel = (e: WheelEvent): void => {
        e.preventDefault();
        if (!pz) return;
        pz.zoomWithWheel(e);
        setScale(pz.getScale());
      };
      // The library fires `panzoomchange` on every transform, whether the wheel, a button or a pinch
      // caused it, so the controls always show the real scale.
      const onChange = (): void => {
        if (pz) setScale(pz.getScale());
      };
      // The transition belongs to the double tap: a drag that followed one would be left to catch up
      // with the finger.
      const endEase = (e: TransitionEvent): void => {
        if (e.propertyName === "transform") stage.style.transition = "";
      };
      stage.addEventListener("panzoomchange", onChange);
      stage.addEventListener("transitionend", endEase);
      container.addEventListener("wheel", wheel, { passive: false });
      unbind = () => {
        stage.removeEventListener("panzoomchange", onChange);
        stage.removeEventListener("transitionend", endEase);
        container.removeEventListener("wheel", wheel);
      };
    }),
  );

  /** Stand the picture at `to` around the point a finger landed on.
   *
   *  The library is not asked for the move: `zoomToPoint` writes `transition: none` itself, and it
   *  writes on the next frame, so nothing is on the element when the call returns. Where the picture
   *  stands is read first, and the library's answer is read once it is written, in the same frame,
   *  before anything is painted. */
  const zoomToPoint = (to: number, x: number, y: number): void => {
    if (!pz) return;
    const stage = box.stage();
    const before = getComputedStyle(stage).transform;
    pz.zoomToPoint(to, { clientX: x, clientY: y });
    setScale(to);
    requestAnimationFrame(() => {
      const after = stage.style.transform;
      if (prefersReducedMotion() || before === after) return;
      stage.style.transition = "none";
      stage.style.transform = before;
      // The browser has to have seen the start before it can carry it.
      stage.getBoundingClientRect();
      stage.style.transition = `transform ${TAP_ZOOM_MS}ms ${EASE}`;
      stage.style.transform = after;
    });
  };

  const stepTo = (to: number | undefined): void => {
    setScale(to ?? box.min);
  };

  return {
    scale,
    zoomToPoint,
    zoomIn: (): void => {
      pz?.zoomIn();
      stepTo(pz?.getScale());
    },
    zoomOut: (): void => {
      pz?.zoomOut();
      stepTo(pz?.getScale());
    },
  };
}

/** How long a double tap takes the picture to get where it is going. */
const TAP_ZOOM_MS = 240;

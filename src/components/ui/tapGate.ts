// src/components/ui/tapGate.ts - tells whether a touch was one tap.
//
// A full-screen picture closes on a single tap, the way the Photos app does. The gestures that
// must not close it happen on the same picture: a pan moves it, and a pinch has two fingers that
// go down together and lift at different times. So the gate counts fingers and measures the press.
// It does not depend on any single event name, because engines disagree about which events a
// gesture produces.
//
// `watchTaps` listens on the window: a finger can leave the picture while it is still down, so
// the release does not always arrive at the picture. The caller says which targets it owns: a
// press on a button above the picture is not a tap on the picture.

/** The part of a pointer event that the gate reads. A real `PointerEvent` fits it as it is. */
export type TapPointer = {
  target: EventTarget | null;
  timeStamp: number;
  clientX: number;
  clientY: number;
  /** 0 is the primary button: the left mouse button, or a finger. */
  button: number;
  /** What made the press: "touch" is a finger, "mouse" is a cursor. Only a finger has a double tap
   *  in front of a picture. */
  pointerType: string;
};

/** How long a press still counts as a tap. Past it the reader is holding, not tapping. */
const TAP_MS = 400;

/** How long a second tap has to arrive in to be the same gesture. A caller that answers a double
 *  tap holds the first one for this long, because the first tap of a double tap would otherwise be
 *  taken for a single one. */
export const DOUBLE_TAP_MS = 280;

/** Where a press landed, and whether a finger made it. */
export type TapPoint = { x: number; y: number; finger: boolean };

/** How far a finger may drift while it is down. A pan moves by more than this. */
export const TAP_SLOP = 10;

/** The browser sends a click for a tap after the release. On Android WebView the gap was 5 ms.
 *  This window leaves room for engines that send the click later. */
const CLICK_AFTER_TAP_MS = 250;

export type TapGate = {
  /** For every `pointerdown`. Call it in the capture phase: a listener on the element can stop
   *  the press from bubbling, and then it never reaches here. */
  down(event: TapPointer): void;
  /** For every `pointerup`. Register it where the release always arrives: the window. */
  up(event: TapPointer): void;
  /** For every `pointercancel`. */
  cancel(): void;
  /** Whether a finger is down now. A tap that turns into a pinch has one by the time the next tap
   *  would be answered. */
  holding(): boolean;
};

/** Watches presses and calls `onTap` once for a single tap on a watched target. */
export function makeTapGate(opts: {
  /** Whether this press landed on something that the caller watches. */
  owns: (target: EventTarget | null) => boolean;
  /** A single tap, and where it landed. */
  onTap: (point: TapPoint) => void;
}): TapGate {
  let fingers = 0;
  let extraFinger = false;
  let onWatched = false;
  let downTime = 0;
  let downX = 0;
  let downY = 0;
  let finger = false;

  const reset = () => {
    fingers = 0;
    extraFinger = false;
    onWatched = false;
  };

  return {
    down(event) {
      // The browser's menu opens on a right press, and that menu takes the release. Counting this
      // press leaves a finger down forever.
      if (event.button) return reset();
      fingers += 1;
      if (fingers > 1) extraFinger = true;
      onWatched = opts.owns(event.target);
      if (!onWatched) return;
      downTime = event.timeStamp;
      downX = event.clientX;
      downY = event.clientY;
      finger = event.pointerType === "touch";
    },

    up(event) {
      fingers = Math.max(0, fingers - 1);
      const stillHeld = fingers > 0;
      const heldMs = event.timeStamp - downTime;
      const drifted = Math.max(
        Math.abs(event.clientX - downX),
        Math.abs(event.clientY - downY),
      );
      const tapped =
        onWatched &&
        !extraFinger &&
        !stillHeld &&
        heldMs <= TAP_MS &&
        drifted <= TAP_SLOP;
      if (!stillHeld) {
        extraFinger = false;
        onWatched = false;
      }
      if (tapped) opts.onTap({ x: downX, y: downY, finger });
    },

    // The browser takes a gesture over (a system swipe, or the OS reclaiming the touch) and never
    // says what the reader meant, so this only resets.
    cancel: reset,

    holding: () => fingers > 0,
  };
}

/** Watch the window for a single tap, and call `onTap` once for each tap. It reads the press in
 *  the capture phase, because a widget that pans the picture stops it from bubbling. The browser
 *  sends a click for a tap after the release, and by then the tap has often closed the surface
 *  under the finger, so that click would land on whatever sits behind it. `watchTaps` stops it.
 *  Returns the call that stops watching. */
export function watchTaps(opts: {
  owns: (target: EventTarget | null) => boolean;
  onTap: () => void;
  /** A second tap inside `DOUBLE_TAP_MS` of the first. Given this, the first tap waits out that
   *  window, because the surface cannot tell a single tap from the start of a double one any
   *  earlier. */
  onDoubleTap?: (x: number, y: number) => void;
}): () => void {
  // The removal sits on a bare timer. Cleanup owned by the closing surface would remove the
  // listener before the click arrives.
  const blockNextClick = () => {
    // The document is held, not looked up again: the timer can outlive the page that scheduled it,
    // and a test environment drops its document between files.
    const doc = document;
    const block = (e: MouseEvent) => e.stopPropagation();
    doc.addEventListener("click", block, true);
    setTimeout(
      () => doc.removeEventListener("click", block, true),
      CLICK_AFTER_TAP_MS,
    );
  };
  let pending: ReturnType<typeof setTimeout> | undefined;
  const gate = makeTapGate({
    owns: opts.owns,
    onTap: ({ x, y, finger }) => {
      blockNextClick();
      // Two clicks of a mouse are two clicks at the same thing, so a cursor is answered at once:
      // holding it back would cost a click for nothing.
      if (!opts.onDoubleTap || !finger) {
        opts.onTap();
        return;
      }
      if (pending !== undefined) {
        clearTimeout(pending);
        pending = undefined;
        opts.onDoubleTap(x, y);
        return;
      }
      pending = setTimeout(() => {
        pending = undefined;
        // A finger down by now belongs to a pinch, and a pinch is not a tap on anything.
        if (gate.holding()) return;
        opts.onTap();
      }, DOUBLE_TAP_MS);
    },
  });
  window.addEventListener("pointerdown", gate.down, true);
  window.addEventListener("pointerup", gate.up);
  window.addEventListener("pointercancel", gate.cancel);
  // A long press opens a callout and sends no `pointercancel`: the menu is the only notice here.
  window.addEventListener("contextmenu", gate.cancel);
  return () => {
    if (pending !== undefined) clearTimeout(pending);
    window.removeEventListener("pointerdown", gate.down, true);
    window.removeEventListener("pointerup", gate.up);
    window.removeEventListener("pointercancel", gate.cancel);
    window.removeEventListener("contextmenu", gate.cancel);
  };
}

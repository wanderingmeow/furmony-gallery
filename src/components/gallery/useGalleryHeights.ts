// src/components/gallery/useGalleryHeights.ts - the two heights a card answers while a finger
// carries it: the held height and the landing height.
import type { Accessor } from "solid-js";
import { isClip, slotHeight, type GallerySlot } from "./slots";

export function useGalleryHeights(box: {
  /** The square riding into the card, or nothing while no move is in hand. */
  aside: Accessor<number | null>;
  /** The square the move started on. */
  origin: Accessor<number>;
  /** How far the finger has opened the pair. */
  progress: Accessor<number>;
  /** The squares in swipe order. */
  slots: Accessor<readonly GallerySlot[]>;
  finish: () => number;
  picture: {
    /** The height that the box is painted at with no move in hand. */
    takeStand: Accessor<number>;
    /** The height a picture of a known shape takes here. */
    heightOf: (url: string) => number | undefined;
    /** The height of the clip's standing frame here. */
    videoHeight: Accessor<number | undefined>;
  };
}) {
  // The height a finger takes hold of is read when the finger arrives. Reading it on the first
  // painted frame lets a resize or a picture arriving under the finger replace it, and a return to
  // the square rides back to that height. The clip's cover is the common case: its shape is short
  // while the square stands at the player's height.
  let stoodFor: number | null = null;
  let stoodFrom = 0;
  let grippedHeight = 0;
  let freshGrab = false;

  const standAt = (at: number): number | undefined => {
    return slotHeight(box.slots()[Math.min(at, box.finish())], {
      picture: box.picture.heightOf,
      video: box.picture.videoHeight,
    });
  };

  // The height that the card holds through the move. A move that touches the clip holds the player's
  // frame height on both ends. The card is the clip's card from the first pixel, and a move that
  // comes back has no shorter height to fall into. The cover's shape only draws the picture inside
  // the frame.
  const heights = (): { from: number; to: number } | null => {
    const at = box.aside();
    if (at === null) return null;
    if (stoodFor !== at || freshGrab) {
      stoodFor = at;
      stoodFrom = grippedHeight;
      freshGrab = false;
    }
    const one = box.slots()[at];
    const origin = box.slots()[Math.min(box.origin(), box.finish())];
    if (isClip(one) || isClip(origin)) {
      const frame = box.picture.videoHeight();
      return frame ? { from: frame, to: frame } : null;
    }
    const to = box.picture.heightOf(one?.url ?? "");
    return stoodFrom && to ? { from: stoodFrom, to } : null;
  };

  // The height that the box stands at when the slide ends. A turn away from the clip lands on the other
  // square's own height; a move that comes back keeps the height it held through the drag.
  const destination = (steps: number): number | null => {
    const at = steps === 0 ? box.origin() : (box.aside() ?? box.origin());
    return standAt(at) ?? null;
  };

  // Progress is read first and unconditionally: a move drives the box through it, and a shape that
  // is not known yet must not take that dependency away. Returning early on the shapes alone leaves
  // the box painted at one height for the rest of the move, because nothing asks for the finger
  // again.
  const blend = (): { from: number; to: number; at: number } | null => {
    const at = box.progress();
    const one = heights();
    return one === null ? null : { ...one, at };
  };

  return {
    heights,
    destination,
    blend,
    /** A finger took hold of the card. Remember the stand before the picture under it changes. */
    grip: (): void => {
      grippedHeight = box.picture.takeStand();
      freshGrab = true;
    },
  };
}

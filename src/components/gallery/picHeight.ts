import { EASE } from "../../draw/anim";
import { PICTURE_FADE_MS } from "./galleryTiming";

/** The height a picture stands at: a held one takes the ceiling the screen gives, a measured one
 *  fills the width and stops there. 0 leaves the decision to the layout. */
export function fittedHeight(
  pic: { naturalWidth: number; naturalHeight: number },
  width: number,
  cap: number,
  held = false,
): number {
  if (held) return cap;
  if (width <= 0 || pic.naturalHeight <= 0) return 0;
  return Math.min(width / (pic.naturalWidth / pic.naturalHeight), cap);
}

/** The height the picture is drawn at: the ceiling when held, then the height it measured at, then
 *  the one the skeleton held. */
export function heightStyle(box: {
  held: boolean;
  cap: number;
  measured: number;
  skeleton: number;
}): string {
  if (box.held) return `${box.cap}px`;
  if (box.measured) return `${box.measured}px`;
  if (box.skeleton) return `${box.skeleton}px`;
  return "auto";
}

/** The transition a picture carries, as numbers the calling code can reason about. `heightMs` of
 *  zero leaves the height with the finger or with the box it already stands at. */
export type MoveStyle = {
  heightMs: number;
  opacityMs: number;
  easing?: string;
};

export function moveStyle(motion: {
  still: boolean;
  eased: boolean;
}): MoveStyle {
  if (motion.still) return { heightMs: 0, opacityMs: PICTURE_FADE_MS };
  // The height and the arriving layer start together and stop together. A strip pick is one move
  // of one square: two clocks ending apart read as the box settling a second time.
  if (motion.eased)
    return {
      heightMs: PICTURE_FADE_MS,
      opacityMs: PICTURE_FADE_MS,
      easing: EASE,
    };
  return { heightMs: 0, opacityMs: 0 };
}

/** The one place the numbers become CSS. */
export function moveCss(style: MoveStyle): string {
  if (style.heightMs === 0)
    return style.opacityMs ? `opacity ${style.opacityMs}ms` : "none";
  return `height ${style.heightMs}ms ${style.easing ?? EASE}, opacity ${style.opacityMs}ms`;
}

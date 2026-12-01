// src/components/gallery/usePictureBox.ts - the shape of the picture box, and the resize that
// redoes it.
import {
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  untrack,
  type Accessor,
} from "solid-js";
import { watchSize } from "../ui/viewport";
import { preloadImage } from "../../data/image";
import { heightStyle, moveCss, moveStyle, fittedHeight } from "./picHeight";

// A debut clip is shot standing up, so the box opens to this shape while it plays.
const PORTRAIT_VIDEO = 16 / 9;

export function usePictureBox(box: {
  /** The square the user is on is the clip's own. */
  atClip: Accessor<boolean>;
  /** The picture on screen. */
  shown: Accessor<string>;
  /** The square the user is on. */
  current: Accessor<string>;
  /** How far the box is opened between the two squares a move carries: nothing at the square
   *  standing at the origin, everything at the square riding in. Nothing while no move is in hand. */
  blend: Accessor<{ from: number; to: number; at: number } | null>;
  /** Whether the square at the origin is the clip's, whose frame is taller than a still's. */
  clipAtOrigin: Accessor<boolean>;
  /** A move is carrying the clip's square in. Its cover is drawn at the frame's height from the
   *  first pixel, so the card does not rise from a still's height after the slide. */
  clipAhead: Accessor<boolean>;
  /** A swipe move is in hand: the finger drives the height, and the ceiling stays put. */
  moved: Accessor<boolean>;
  /** The tallest a still may stand. */
  cap: Accessor<number>;
  /** Stand at the height the screen gives, whatever the shape of the picture. */
  holdHeight: Accessor<boolean>;
  /** The height a clip is played at, above the one a still is given. */
  clipMaxH: Accessor<number | undefined>;
  /** The flow has left the skeleton, so there are pixels to redo. */
  settled: Accessor<boolean>;
  /** The height the skeleton stood the box at. */
  skeleton: Accessor<number>;
  /** The card around the box is as tall as the picture. */
  onHeightChange?: () => void;
}) {
  const [height, setHeight] = createSignal(0);
  const [width, setWidth] = createSignal(0);
  let wrapperEl!: HTMLDivElement;
  let picEl!: HTMLImageElement;

  // The shapes seen so far. A square carried in by a finger has to stand at its own height before it
  // is drawn, and the only record of that shape is the picture that drew here or was asked for.
  const shapes = new Map<
    string,
    { naturalWidth: number; naturalHeight: number }
  >();
  // A new shape reaches the height blend even without a change to the height signal.
  const [shapeRev, setShapeRev] = createSignal(0);

  const at = (pic: { naturalWidth: number; naturalHeight: number }): number =>
    fittedHeight(
      pic,
      wrapperEl ? wrapperEl.clientWidth : 0,
      box.cap(),
      box.holdHeight(),
    );

  const fit = (
    url: string,
    pic: { naturalWidth: number; naturalHeight: number },
  ): number => {
    // The shape belongs to the address it was fetched for. The square asking is not always the one
    // on screen: a card carried in by a finger arrives while another square still stands there.
    if (url && pic.naturalWidth > 0) {
      shapes.set(url, pic);
      setShapeRev((n) => n + 1);
    }
    return at(pic);
  };

  /** The height a picture of this shape stands at here, or nothing while its shape is unknown. */
  const heightOf = (url: string): number | undefined => {
    shapeRev();
    const one = shapes.get(url);
    return one ? at(one) : undefined;
  };

  /** Record the shape of a picture from a fetch that drew no element. */
  const remember = (
    url: string,
    pic: { naturalWidth: number; naturalHeight: number },
  ): void => {
    if (url && pic.naturalWidth > 0) {
      shapes.set(url, pic);
      setShapeRev((n) => n + 1);
    }
  };

  /** The shapes of the squares a finger can turn to, asked for now. A move opens the box between two
   *  heights, so both have to be known before the finger arrives. A picture already in memory still
   *  has to be asked for: the table is what the move reads, and a picture sitting in the browser's
   *  cache says nothing about it. */
  const rememberShapes = (urls: (string | undefined)[]): void => {
    for (const url of urls) {
      if (!url || url === box.shown()) continue;
      void preloadImage(url).ready.then((pic) => remember(url, pic));
    }
  };

  // Bilibili draws its cover across, so the tall frame is kept until the picture asked for is the
  // picture on screen: handing it back when the square is left drops the box to the cover's shape
  // mid-switch.
  const [frameHeld, setFrameHeld] = createSignal(false);
  createEffect(
    on([box.atClip, box.shown, box.current], ([isClip, drawn, wanted]) => {
      if (isClip) {
        setFrameHeld(true);
        return;
      }
      if (drawn && drawn === wanted) setFrameHeld(false);
    }),
  );
  // While a move is in hand the ceiling is the one the origin square stands at: the frame the
  // incoming clip asks for would press the other square's height down as well, and the two ends of
  // the move would stop being comparable.
  const tall = () =>
    box.clipAtOrigin() || box.clipAhead() || (frameHeld() && !box.moved());
  const ceiling = () =>
    tall() && !box.holdHeight() ? (box.clipMaxH() ?? box.cap()) : box.cap();
  // The height that the clip's standing frame takes at this width, whether the clip is on screen or
  // being carried in. A move into the clip reads this height. The cover's wide shape stays out of
  // the box.
  const videoHeight = (): number | undefined => {
    if (box.holdHeight() || width() <= 0) return undefined;
    return Math.min(Math.round(width() * PORTRAIT_VIDEO), ceiling());
  };
  // The height that the box stands at with no move in hand. A clip's frame takes that height from
  // the player's shape; the picture under the frame only records the cover's shape. The picture box
  // and every move read this one answer, so a settle never pulls the box away from what was painted.
  const takeStand = (): number => {
    if (tall()) {
      const frame = videoHeight();
      if (frame !== undefined) return frame;
    }
    return height();
  };

  // A refit lands in the same frame, because the card measures against it right after.
  const [eased, setEased] = createSignal(true);
  // The height the box stands at: how far the move has opened between the two squares, or the height
  // the picture on screen stands at. A square carried in is letterboxed in that height, so the two
  // cards of a move share one measure that follows the finger.
  const stood = (): number => {
    const one = box.blend();
    return one === null ? takeStand() : one.from + (one.to - one.from) * one.at;
  };

  const painted = createMemo(() =>
    heightStyle({
      held: box.holdHeight(),
      cap: box.cap(),
      measured: stood(),
      skeleton: box.skeleton(),
    }),
  );
  const picBox = () => ({
    height: painted(),
    "max-height": `${ceiling()}px`,
  });
  // While a move is in hand the height follows the finger, so nothing may be eased towards it: an
  // eased height trails the finger, and the slide then starts from a height the reader is not
  // looking at.
  const transition = createMemo(() =>
    moveStyle({
      still: box.holdHeight() || box.blend() !== null,
      eased: eased(),
    }),
  );
  const picMove = () => moveCss(transition());

  // Stand the box at `h` in this frame, with nothing on its way there.
  const stand = (h: number): void => {
    setEased(false);
    setHeight(h);
    requestAnimationFrame(() => setEased(true));
  };

  const refit = () => {
    if (wrapperEl) setWidth(wrapperEl.clientWidth);
    // The observer follows the box's height, so a drag that opens the box would call this on every
    // frame. A shape measured during a move belongs to the picture the finger is carrying, not to
    // the square the card stands on. The next still frame measures it with the settled path.
    if (!untrack(box.settled) || !picEl || box.blend() !== null) return;
    // The shape belongs to the address the element answers for. A move redraws the box at new
    // heights, and the observer that follows the height would otherwise file the picture the
    // element still holds under the address it is about to show, and the two ends of the next move
    // would be measured from the same square.
    const wanted = box.current();
    if (picEl.src !== wanted) return;
    const h = fit(wanted, picEl);
    // The same height is not a change: skipping it leaves the easing and the card around it alone.
    if (h <= 0 || h === height()) return;
    stand(h);
  };

  // The square a move ended on while its shape was unknown: the box is still standing at the height
  // the move came from, and the height that replaces it is that square taking its stand. The reader
  // watched the box follow the finger, so the height easing is off for that write: leaving it on
  // makes the box run the whole height again, from the square that was just left.
  const [landing, setLanding] = createSignal<string | null>(null);

  // Where a move ends, the box takes the height of the square that arrived. The slide's height
  // animation is let go before that number is written, so the box is briefly standing at the height
  // the move started from.
  createEffect(
    on(
      box.blend,
      (one) => {
        if (one !== null) return;
        const h = heightOf(box.current());
        if (!h || h <= 0) {
          setLanding(box.current());
          return;
        }
        setLanding(null);
        if (h !== height()) stand(h);
      },
      { defer: true },
    ),
  );

  // A height the flow hands over is the box taking its stand, except where the square on screen is
  // the one a move ended on without a shape: that one is painted where it stands, not eased to.
  const raise = (h: number): void => {
    if (landing() !== box.current()) {
      setHeight(h);
      return;
    }
    setLanding(null);
    stand(h);
  };

  let stopWidth: (() => void) | undefined;
  const watchWidth = (el: HTMLDivElement) => {
    wrapperEl = el;
    setWidth(el.clientWidth);
    stopWidth = watchSize(el, refit);
  };
  const watchPic = (el: HTMLImageElement) => (picEl = el);
  onCleanup(() => stopWidth?.());
  createEffect(on(box.cap, refit));

  // The card measures the first height itself, hence `defer: true`.
  const report = (): void => {
    const stood = box.holdHeight() ? box.cap() : height();
    if (stood > 0) box.onHeightChange?.();
  };
  createEffect(on([height, box.cap], report, { defer: true }));

  return {
    height,
    width,
    stand,
    raise,
    fit,
    rememberShapes,
    heightOf,
    watchWidth,
    watchPic,
    videoHeight,
    takeStand,
    picBox,
    picMove,
  };
}

// src/components/gallery/usePictureMark.ts - what the box says when the square it is on has no
// picture to show.
import { createEffect, createSignal, on, type Accessor } from "solid-js";
import type { XGallery, XStopped } from "../../stores/xReachStore";
import { imageKey, onImageError } from "../../data/image";

export function usePictureMark(
  box: {
    /** The square the user is on. */
    current: Accessor<string>;
    /** The picture on screen. */
    shown: Accessor<string>;
  },
  gallery: XGallery,
) {
  const [broken, setBroken] = createSignal(false);

  // The answer is asked of the square the user is on: the box may still be holding the pixels of
  // the square they left.
  const readOnX = () => gallery.blocked(box.current());
  // The mark is the answer the wait was for, so the wait ends with it.
  const marked = () => broken() || readOnX() !== undefined;

  // The words stay while the mark fades out: a picture arriving late must not rewrite the sentence
  // on its way off the screen.
  let held: XStopped | undefined;
  createEffect(
    on(marked, (up) => {
      if (up) held = readOnX();
    }),
  );
  const said = () => (marked() ? readOnX() : held);

  createEffect(
    on(box.shown, (url) => {
      setBroken(false);
      // The address going into the document is the sheet asking. The clock runs once.
      gallery.watched(url);
    }),
  );

  return {
    marked,
    /** Why the box is marked, for as long as the user can see the mark. */
    said,
    /** The address the document is answering for. */
    onScreen: box.shown,
    /** The read the squares' small copies share. */
    gallery,
    /** A picture drew, so the host it was asked of answers. */
    arrived: (url: string): void => {
      gallery.arrived(url);
    },
    /** The address that came back with a failure. */
    failed: (url: string): void => {
      setBroken(true);
      gallery.refused(url);
    },
  };
}

export type PictureMark = ReturnType<typeof usePictureMark>;

/**
 * What a box does when the picture it asked for answers, in either direction.
 *
 * The host is asked about the address the element carries, since that is the one the network saw. A
 * failure on an older address is the older request coming back and says nothing about the square the
 * user is on, so it is not reported.
 *
 * `drawn` is the box's own word that the element has stopped waiting: pixels, or the lack of them.
 * `loaded` is the measure taken while there is a picture to measure.
 */
export function usePictureArrival(
  mark: PictureMark,
  box: {
    drawn: (pic: HTMLImageElement) => void;
    loaded?: (pic: HTMLImageElement) => void;
  },
) {
  const picture = (e: Event): HTMLImageElement =>
    e.currentTarget as HTMLImageElement;
  return {
    onLoad: (e: Event): void => {
      box.drawn(picture(e));
      box.loaded?.(picture(e));
      mark.arrived(picture(e).src);
    },
    onError: (e: Event): void => {
      const img = picture(e);
      box.drawn(img);
      // A swap schedules another try; a failure is reported only when no address is left and
      // the element still carries the picture the square is asking for.
      if (!onImageError(e) && imageKey(img.src) === imageKey(mark.onScreen()))
        mark.failed(mark.onScreen());
    },
  };
}

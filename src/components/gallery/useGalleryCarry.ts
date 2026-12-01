// src/components/gallery/useGalleryCarry.ts - one hold and one grip time for a moving card.
// The flow, the player and ClipLayer read the same hold. Answers taken at grip stay until land.
import { createSignal, type Accessor } from "solid-js";
import { imageReady } from "../../data/image";
import type { XStopped } from "../../stores/xReachStore";

export function useGalleryCarry(held: Accessor<boolean>) {
  // A cache hit or a drawn element gives pixels. A known shape gives none.
  const [painted, setPainted] = createSignal<Set<string>>(new Set());
  const [touching, setTouching] = createSignal(false);
  const [originMark, setOriginMark] = createSignal<XStopped>();
  const [originEmpty, setOriginEmpty] = createSignal(false);
  const [blanked, setBlanked] = createSignal(false);
  let fresh = true;

  const hasPixels = (url?: string): boolean =>
    !!url && (imageReady(url) || painted().has(url));

  const carried = (): boolean => held() || touching();

  // The mark and the empty box are read at grip and kept until land.
  const grip = (url: string, reason: XStopped | undefined): void => {
    setTouching(true);
    if (!fresh) return;
    setOriginMark(reason);
    setOriginEmpty(!hasPixels(url));
    fresh = false;
  };

  // A strip pick or an edge tap takes the ordinary fade path.
  const pick = (): void => {
    setBlanked(false);
    setOriginMark(undefined);
    setOriginEmpty(false);
    fresh = true;
  };

  const turn = (): void => {
    setBlanked(true);
  };

  // The bitmap is cleared only by a load for the current address.
  const drawn = (url: string, shown: string): void => {
    setPainted((one) => (one.has(url) ? one : new Set(one).add(url)));
    if (url === shown) setBlanked(false);
  };

  // Land releases the hold and leaves the bitmap cleared until its picture loads.
  const land = (): void => {
    setTouching(false);
    setOriginMark(undefined);
    setOriginEmpty(false);
    fresh = true;
  };

  const incomingEmpty = (url?: string): boolean =>
    carried() && !!url && !hasPixels(url);

  const blankOld = (url: string): boolean => blanked() && !hasPixels(url);

  return {
    carried,
    grip,
    pick,
    turn,
    drawn,
    land,
    originMark,
    originEmpty,
    incomingEmpty,
    blankOld,
  };
}

export type GalleryCarry = ReturnType<typeof useGalleryCarry>;

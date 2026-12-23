import { createEffect, createMemo, createSignal, on, untrack } from "solid-js";
import { imageReady } from "../../data/image";
import { useXGallery } from "../../stores/xReachStore";
import type { DebutVideo } from "../../data/debuts";
import {
  isClip,
  slotFace,
  type ClipSlot,
  type GallerySlot,
  type SquareKind,
} from "./slots";
import { createGalleryFlow, type ArtBox } from "./galleryFlow";
import { createClipPlayer } from "./GalleryClip";
import { createSwipePaging } from "./useSwipePaging";
import { usePictureMark, usePictureArrival } from "./usePictureMark";
import { useGalleryHeights } from "./useGalleryHeights";
import { usePictureBox } from "./usePictureBox";
import { useGalleryCarry } from "./useGalleryCarry";

/** The state and rules behind one gallery card. The card renders these answers. */
export function useGallerySession(props: {
  slots: GallerySlot[];
  index: () => number;
  setIndex: (i: number) => void;
  onOpenFull: () => void;
  maxH?: number;
  holdHeight?: boolean;
  onPicHeightChange?: () => void;
  bleed?: () => number;
  gap?: () => number;
  clipMaxH?: number;
}) {
  const count = () => props.slots.length;
  let sizedEl: HTMLImageElement | undefined;
  const shownAt = () =>
    swipe.returning() ? props.index() : (swipe.aside() ?? props.index());
  const slot = () => props.slots[Math.min(shownAt(), count() - 1)];
  const originSlot = () => props.slots[Math.min(swipe.origin(), count() - 1)];
  const clipAtOrigin = () => isClip(originSlot());

  const measure = useGalleryHeights({
    aside: () => swipe.aside(),
    origin: () => swipe.origin(),
    progress: () => swipe.progress(),
    slots: () => props.slots,
    finish: () => count() - 1,
    picture: {
      takeStand: () => pic.takeStand(),
      heightOf: (url) => pic.heightOf(url),
      videoHeight: () => pic.videoHeight(),
    },
  });
  const { heights, destination, blend } = measure;
  const clipSlot = (): ClipSlot | undefined => {
    const one = slot();
    return isClip(one) ? one : undefined;
  };
  const atClip = () => clipSlot() !== undefined;
  const content = (): SquareKind =>
    atClip() ? "clip" : mark.marked() ? "mark" : "picture";

  const swipe = createSwipePaging({
    width: () => pic.width(),
    gap: () => 2 * (props.gap?.() ?? 0),
    index: () => props.index(),
    count,
    sized: () => sizedEl,
    heights,
    onGrab: () => {
      flow.send({ type: "hold" });
      carry.grip(current(), mark.marked() ? mark.said() : undefined);
      measure.grip();
    },
    destination,
    // The box rides the slide through WAAPI; writing its height at the start would let the sheet
    // measure a half-slid box and resize against the wrong end.
    onLand: (h) => {
      if (h > 0) pic.stand(h);
      carry.land();
      flow.send({ type: "release" });
    },
    onTurn: (at) => {
      carry.turn();
      props.setIndex(at);
    },
  });
  const carry = useGalleryCarry(swipe.held);
  const listingClip = (): DebutVideo | undefined => {
    for (const one of props.slots) {
      const face = slotFace(one);
      if (face.clip) return face.clip;
    }
  };
  const current = (): string => slot()?.url ?? "";

  const clip = createClipPlayer({
    atClip,
    index: shownAt,
    first: () => props.slots[0]?.url,
    bv: () => listingClip()?.bv,
    cover: () => props.slots.find(isClip)?.url,
    held: carry.carried,
  });
  const playing = clip.playing;

  const show = (at: number): void => {
    flow.send({ type: "release" });
    clip.stop();
    carry.pick();
    props.setIndex(at);
  };
  const tapped = (): void => (atClip() ? clip.play() : props.onOpenFull());
  const ask = (at: number): void => {
    if (at === props.index()) {
      if (clip.playing()) clip.stop();
      return;
    }
    show(at);
  };

  const turns = (delta: number): boolean => {
    const next = props.index() + delta;
    return content() !== "mark" && next >= 0 && next < count();
  };
  const step = (delta: number): void => {
    if (!turns(delta)) return;
    show(props.index() + delta);
  };

  const bleed = () => props.bleed?.() ?? 0;
  const cap = () => props.maxH ?? 400;
  let skeletonH = 0;

  const readyNow = untrack(() => !!current() && imageReady(current()));
  const [shown, setShown] = createSignal(untrack(current));
  const [drawn, setDrawn] = createSignal(readyNow);
  const gallery = useXGallery();
  const mark = usePictureMark({ current, shown }, gallery);
  const blankOld = () => carry.blankOld(shown());
  const arrival = usePictureArrival(mark, {
    drawn: (pic) => {
      setDrawn(true);
      carry.drawn(pic.src, shown());
    },
    loaded: (el) => pic.raise(pic.fit(el.src, el)),
  });

  const [settled, setSettled] = createSignal(readyNow || count() === 0);
  const pic = usePictureBox({
    atClip,
    shown,
    current,
    blend,
    clipAtOrigin,
    clipAhead: () => {
      const at = swipe.aside();
      return at !== null && isClip(props.slots[at]);
    },
    moved: () => swipe.held(),
    cap,
    holdHeight: () => !!props.holdHeight,
    clipMaxH: () => props.clipMaxH,
    settled,
    skeleton: () => skeletonH,
    onHeightChange: () => props.onPicHeightChange?.(),
  });

  const art: ArtBox = {
    shown,
    show: setShown,
    height: pic.height,
    heightOf: pic.heightOf,
    raise: pic.raise,
    fit: pic.fit,
  };
  const flow = createGalleryFlow({
    ...art,
    current,
    readyNow,
    count: count(),
    ready: imageReady,
  });
  createEffect(
    on(flow.state, (state) => setSettled(state.type !== "skeleton")),
  );
  createEffect(
    on(current, (src) => {
      if (!src) return;
      flow.send({ type: "ask", src, intent: "pick" });
    }),
  );

  createEffect(
    on([settled, shown, () => props.index()], ([up, url]) => {
      if (!up || !url) return;
      const at = props.index();
      pic.rememberShapes([props.slots[at - 1]?.url, props.slots[at + 1]?.url]);
    }),
  );

  createEffect(
    on(mark.marked, (up) => {
      if (!up) return;
      const state = flow.state();
      const src = current();
      if (!src || state.type === "still") return;
      flow.send({ type: "mark", src });
    }),
  );

  const overlay = createMemo(() => {
    const state = flow.state();
    if (state.type === "loading")
      return { src: state.value.src(), ready: false };
    if (state.type === "fading") return { src: state.value.src, ready: true };
    return null;
  });
  const dimmed = () => flow.state().type === "loading" && !mark.marked();
  const emptyIncoming = (): boolean => {
    const at = swipe.aside();
    return (
      at !== null && !mark.marked() && carry.incomingEmpty(props.slots[at]?.url)
    );
  };
  const waiting = () =>
    !mark.marked() && (emptyIncoming() || blankOld() || dimmed());
  const cardOverlay = () => (emptyIncoming() || blankOld() ? null : overlay());

  return {
    props,
    count,
    bleed,
    cap,
    shownAt,
    slot,
    atClip,
    content,
    current,
    shown,
    arrival,
    listingClip,
    playing,
    swipe,
    carry,
    clip,
    mark,
    gallery,
    pic,
    flow,
    overlay: cardOverlay,
    emptyIncoming,
    blankOld,
    waiting,
    drawn,
    turns,
    step,
    ask,
    tapped,
    show,
    watchSized(el: HTMLImageElement): void {
      sizedEl = el;
      pic.watchPic(el);
    },
    onSkeletonHeight(px: number): void {
      skeletonH = px;
    },
  };
}

export type GallerySession = ReturnType<typeof useGallerySession>;

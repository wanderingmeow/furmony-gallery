// src/components/gallery/galleryFlow.ts - the states one picture box moves through as the user
// asks for squares. The host sends events. Downloads live beside the machine. A reader who turns
// back keeps a fetch. The machine hides pictures from squares the reader left.
import { onCleanup, untrack, type Accessor } from "solid-js";
import { preloadImage } from "../../data/image";
import { FADE_SETTLE_MS } from "./galleryTiming";
import { createSimpleMachine } from "./simpleMachine";

/** A picture and the height it stands at. A height of 0 leaves it to the layout. */
export type Pic = { src: string; h: number };

type Load = { src: string; slid: boolean };

export type GalleryFlow = {
  /** The first picture has not settled. The skeleton holds the art box. */
  skeleton: { value: null; to: "loading" | "still" };
  /** One picture is on screen with nothing in flight. */
  still: { input: Pic; value: Pic; to: "loading" | "still" };
  /** A newer picture is on its way behind the one on screen. */
  loading: {
    input: Load;
    value: { src: Accessor<string> };
    to: "loading" | "fading" | "still";
  };
  /** The newer picture is drawn over the one on screen and waits out its fade. */
  fading: { input: Pic; value: Pic; to: "loading" | "still" };
};

export type GalleryEvent =
  /** A square asked for the picture at this address. */
  | { type: "ask"; src: string; intent: "pick" | "swipe" }
  /** A finger took the card, so the slide becomes the transition. */
  | { type: "hold" }
  /** The card is back at rest, so a later ask may crossfade again. */
  | { type: "release" }
  /** The picture at this address drew. */
  | { type: "ready"; src: string; pic: HTMLImageElement }
  /** The square is marked, so the mark settles the switch. */
  | { type: "mark"; src: string };

type Job = {
  task: ReturnType<typeof preloadImage>;
  pic?: HTMLImageElement;
};

type Transitions = {
  loading: (input: Load) => void;
  fading: (input: Pic) => void;
  still: (input: Pic) => void;
};

// The library types `to` against the current state. Every transition function exists on it at run
// time, including a new ask for the state already on screen.
const transitions = (to: object): Transitions => to as Transitions;

/**
 * The picture box, as far as a switch is concerned: the picture on screen and the height it stands
 * at, each with the one way to change it. Everything a switch may write is here, so a caller that
 * holds an `ArtBox` holds everything the flow can reach.
 */
export interface ArtBox {
  /** The picture on screen. */
  shown: Accessor<string>;
  /** Write the picture on screen. */
  show: (src: string) => void;
  /** The height the box stands at. */
  height: Accessor<number>;
  /** Raise the box to the height a drawn picture stands at. */
  raise: (h: number) => void;
  /** The height already known for an address. */
  heightOf: (url: string) => number | undefined;
  /** The height a picture of this shape stands at here. The shape is kept under the address it was
   *  fetched for, since the square asking is not always the one on screen. */
  fit: (
    url: string,
    pic: { naturalWidth: number; naturalHeight: number },
  ) => number;
}

/**
 * The flow of one picture box. The flow is the only thing that writes the box, so a switch never
 * shows a blank frame.
 */
export function createGalleryFlow(
  box: ArtBox & {
    current: Accessor<string>;
    readyNow: boolean;
    count: number;
    ready: (src: string) => boolean;
  },
) {
  const jobs = new Map<string, Job>();
  let wanted = "";
  let slid = false;
  let holding = false;
  let fadeFrame: number | undefined;

  const toAll = (): Transitions => transitions(flow().to as object);

  const cancelFadeFrame = (): void => {
    if (fadeFrame !== undefined) cancelAnimationFrame(fadeFrame);
    fadeFrame = undefined;
  };

  const jobFor = (src: string): Job => {
    const found = jobs.get(src);
    if (found) return found;
    const task = preloadImage(src);
    const job: Job = { task };
    jobs.set(src, job);
    void task.ready.then((pic) => {
      job.pic = pic;
      send({ type: "ready", src, pic });
    });
    return job;
  };

  const goStill = (input: Pic): void => {
    toAll().still(input);
  };

  const applyPic = (src: string, pic: HTMLImageElement): void => {
    if (src === box.shown()) {
      box.fit(src, pic);
      goStill({ src, h: box.height() });
      return;
    }
    if (slid) {
      goStill({ src, h: box.fit(src, pic) });
      return;
    }
    const h = box.fit(src, pic);
    // A strip pick always crosses fade, including a picture already in memory. Two frames leave
    // one painted frame at zero.
    fadeFrame = requestAnimationFrame(() => {
      fadeFrame = requestAnimationFrame(() => {
        fadeFrame = undefined;
        if (wanted !== src) return;
        // Safari keeps both opacity writes in one paint unless layout is read here.
        void document.body.offsetHeight;
        toAll().fading({ src, h });
      });
    });
  };

  const askSlid = (src: string, job: Job): void => {
    box.show(src);
    // A picture already in memory belongs on the moving card now. A fade would draw the same
    // square twice, once through the slide and once through opacity.
    if (job.pic) {
      applyPic(src, job.pic);
      return;
    }
    if (box.ready(src)) {
      goStill({ src, h: box.heightOf(src) ?? box.height() });
      return;
    }
    toAll().loading({ src, slid });
  };

  const askPick = (src: string, job: Job): void => {
    // A strip pick always crossfades, including a picture already in memory: the overlay has to
    // mount clear before it can fade in.
    toAll().loading({ src, slid });
    if (job.pic) applyPic(src, job.pic);
  };

  const ask = (event: Extract<GalleryEvent, { type: "ask" }>): void => {
    const { src } = event;
    if (!src) return;
    wanted = src;
    slid = event.intent === "swipe" || holding;
    const job = jobFor(src);
    // The first picture keeps the skeleton until it has pixels. A waiting square then goes back to
    // the picture already on screen without throwing its download away.
    if (flow().type === "skeleton") return;
    if (src === box.shown()) {
      cancelFadeFrame();
      goStill({ src, h: box.height() });
      return;
    }
    if (slid) askSlid(src, job);
    else askPick(src, job);
  };

  const hold = (): void => {
    holding = true;
    const state = flow().type;
    if (state !== "loading" && state !== "fading") return;
    cancelFadeFrame();
    box.show(wanted);
    goStill({
      src: wanted,
      h: box.heightOf(wanted) ?? box.height(),
    });
  };

  const onReady = (event: Extract<GalleryEvent, { type: "ready" }>): void => {
    if (flow().type === "skeleton") {
      if (event.src === wanted) goStill({ src: event.src, h: 0 });
      return;
    }
    if (event.src !== wanted) return;
    applyPic(event.src, event.pic);
  };

  const send = (event: GalleryEvent): void => {
    switch (event.type) {
      case "release":
        holding = false;
        return;
      case "hold":
        hold();
        return;
      case "ask":
        ask(event);
        return;
      case "ready":
        onReady(event);
        return;
      case "mark":
        cancelFadeFrame();
        wanted = event.src;
        goStill({ src: event.src, h: 0 });
        return;
    }
  };

  const flow = createSimpleMachine<GalleryFlow>({
    initial:
      box.readyNow || box.count === 0
        ? { type: "still", input: { src: untrack(box.current), h: 0 } }
        : "skeleton",
    states: {
      skeleton: () => null,
      still(input) {
        box.show(input.src);
        if (input.h > 0) box.raise(input.h);
        return input;
      },
      loading(input) {
        const src = (): string => input.src;
        return { src };
      },
      fading(input, to) {
        // The height starts when the layer starts, not when the layer is done. A pick is one move:
        // the layer fades in over a box that is already taking the new square's shape, and both
        // clocks end together.
        box.raise(input.h);
        const fade = setTimeout(() => to.still(input), FADE_SETTLE_MS);
        onCleanup(() => clearTimeout(fade));
        return input;
      },
    },
  });

  onCleanup(() => {
    cancelFadeFrame();
    for (const job of jobs.values()) job.task.cancel();
  });

  return { state: flow, send };
}

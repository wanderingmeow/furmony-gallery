// The gallery opens in one of two ways, and `readyNow` is the switch.
import { render } from "solid-js/web";
import { vi, type Mock } from "vitest";
import type { DebutVideo } from "../../data/debuts";
import {
  DETAIL_PAD_X,
  detailClipHeight,
  detailPictureHeight,
  sheetCardBox,
} from "../../draw/layout";
import { Gallery } from "./Gallery";
import { gallerySlots } from "./slots";

/** The fade a layer reports, read as a number so tests do not copy CSS text. */
export function durationMs(el: HTMLElement | null | undefined): number {
  return Number.parseFloat(el?.style.transitionDuration ?? "");
}

/** A fetch that is still owed an answer, plus the way to give it. */
export type Held = {
  ready: Promise<HTMLImageElement>;
  cancel: Mock;
  /** The answer, or one with a shape of the test's choosing. */
  settle: (pic?: HTMLImageElement) => void;
};

/** The fakes and fixtures the gallery's test files share. */
export function createGalleryTestKit(mocks: {
  imageReady: Mock;
  preloadImage: Mock;
}) {
  const { imageReady, preloadImage } = mocks;

  const URLS = ["https://bucket.test/one.png", "https://bucket.test/two.png"];

  // A picture from a host that gives up on the request.
  const X = "https://pbs.twimg.com/media/AbcDef.jpg?format=jpg&name=medium";

  // One listing's clip, standing among the pictures.
  const CLIP: DebutVideo = {
    bv: "BV1GJ411x7h7",
    cover: "https://i1.hdslb.com/bfs/archive/445b0ba5.jpg",
    seconds: 18,
  };

  // The clip's box stands at whichever of two rules is shorter, and each one wins on hardware a user
  // really has: the clip's own 9:16 shape, and the room the screen leaves. The two windows below are
  // both real, so each rule is read where it is met.
  // A 393x852 phone with a 47pt band leaves 426 of height for the clip while its shape asks 642 of
  // the 361 column the phone gives the art. A still is held to 397.1.
  const PHONE = sheetCardBox(393, 852, {
    top: 47,
    right: 0,
    bottom: 0,
    left: 0,
  });
  const PHONE_ART = PHONE.w - 2 * DETAIL_PAD_X;
  const SCREEN_H = detailPictureHeight(PHONE, "sheet", 47);
  const CLIP_H = detailClipHeight(PHONE, "sheet", 47);
  // A 4K monitor stood on end, the browser in its left third at 2x, is 360 wide and 1920 tall. The
  // screen leaves 960 there, so the shape's 583 is the rule the box stops at.
  const TALL = sheetCardBox(360, 1920);
  const TALL_ART = TALL.w - 2 * DETAIL_PAD_X;
  const TALL_CLIP = detailClipHeight(TALL, "sheet");

  const picture = (): HTMLImageElement =>
    ({
      naturalWidth: 1000,
      naturalHeight: 500,
      complete: true,
    }) as HTMLImageElement;

  const job = (): { ready: Promise<HTMLImageElement>; cancel: () => void } => ({
    ready: Promise.resolve(picture()),
    cancel: vi.fn(),
  });

  /** A download that never answers, which is what a swallowed request does. */
  const hold = (): Held => {
    let settle!: (pic: HTMLImageElement) => void;
    const ready = new Promise<HTMLImageElement>((done) => (settle = done));
    return {
      ready,
      cancel: vi.fn(),
      settle: (pic) => settle(pic ?? picture()),
    };
  };

  // The height a picture holds is pixels one width produced, so a new width must redo it. Each
  // observer is kept with the box it was pointed at, so a test fires the one the gallery aimed at the
  // picture's own box.
  const watchers: { cb: () => void; el: HTMLElement }[] = [];
  const stubObserver = () => {
    watchers.length = 0;
    vi.stubGlobal(
      "ResizeObserver",
      class {
        cb: () => void;
        constructor(cb: () => void) {
          this.cb = cb;
        }
        observe(el: HTMLElement) {
          watchers.push({ cb: this.cb, el });
        }
        disconnect() {}
      },
    );
  };
  const widenWatcher = (pic: HTMLImageElement) =>
    watchers.find((w) => w.el === pic.parentElement)!.cb;
  const widen = (el: HTMLElement, px: number) =>
    Object.defineProperty(el, "clientWidth", { value: px, configurable: true });
  // The gallery measures the element in the document; the job's stand-in never reaches it.
  const withSource = (pic: HTMLImageElement, w: number, h: number) => {
    Object.defineProperty(pic, "naturalWidth", {
      value: w,
      configurable: true,
    });
    Object.defineProperty(pic, "naturalHeight", {
      value: h,
      configurable: true,
    });
  };

  /** The addresses asked of the browser, and the jobs still owed an answer. */
  // Every address that the gallery asked for, in order. A settle also asks for the neighbours' shapes, so
  // one address can be asked for twice and the map alone cannot say which job was let go.
  const asked: { src: string; job: Held }[] = [];

  const queue = (): Map<string, Held> => {
    const jobs = new Map<string, Held>();
    asked.length = 0;
    preloadImage.mockImplementation((src: string) => {
      const job = hold();
      asked.push({ src, job });
      jobs.set(src, job);
      return job;
    });
    return jobs;
  };

  const neverSettles = (): {
    ready: Promise<HTMLImageElement>;
    cancel: () => void;
  } => ({
    ready: new Promise<HTMLImageElement>(() => {}),
    cancel: vi.fn(),
  });

  function mount(
    props: {
      images?: string[];
      maxH?: number;
      holdHeight?: boolean;
      index?: () => number;
      setIndex?: (i: number) => void;
      video?: () => DebutVideo | undefined;
      videoAfter?: () => number;
      clipMaxH?: number;
      gap?: () => number;
      onOpenFull?: () => void;
    } = {},
  ): {
    host: HTMLElement;
    done: () => void;
  } {
    const host = document.createElement("div");
    document.body.appendChild(host);
    // The squares are built the way the detail builds them: the pictures, and the clip standing among
    // them with its cover as the square's picture.
    const built = () => {
      const clip = props.video?.();
      return gallerySlots(
        props.images ?? URLS,
        [],
        clip && { url: clip.cover, thumb: clip.cover, clip },
        props.videoAfter?.() ?? 0,
      );
    };
    const dispose = render(
      () => (
        <Gallery
          slots={built()}
          index={() => 0}
          setIndex={() => {}}
          onOpenFull={() => {}}
          {...props}
        />
      ),
      host,
    );
    return {
      host,
      done: () => {
        dispose();
        host.remove();
      },
    };
  }

  const mainPic = (host: HTMLElement): HTMLImageElement | null =>
    host.querySelector("img");
  // Pictures and frames arrive on layers over the box. The layer fades and decides whether a tap
  // reaches them.
  const onLayer = (el: Element | null | undefined): HTMLElement =>
    el!.parentElement as HTMLElement;
  // The thumbnail boxes use the same fill, so this looks for the placeholder height.
  const skeletonBlock = (host: HTMLElement): HTMLElement | null =>
    host.querySelector(".sk-bar.h-72");

  const reset = (): void => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    imageReady.mockReturnValue(false);
    preloadImage.mockReturnValue(job());
  };

  return {
    URLS,
    X,
    CLIP,
    PHONE_ART,
    SCREEN_H,
    CLIP_H,
    TALL_ART,
    TALL_CLIP,
    picture,
    job,
    hold,
    stubObserver,
    widenWatcher,
    widen,
    withSource,
    asked,
    queue,
    neverSettles,
    mount,
    mainPic,
    onLayer,
    skeletonBlock,
    reset,
  };
}

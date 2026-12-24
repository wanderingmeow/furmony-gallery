import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSignal } from "solid-js";
import { createXGallery, X_STALL_MS } from "../../stores/xReachStore";
import { tr } from "../../i18n";
import { reduceMotion } from "../../testSetup";
import { PICTURE_FADE_MS } from "./galleryTiming";
import { sideOf } from "./swipeMath";
const { imageReady, preloadImage } = vi.hoisted(() => ({
  imageReady: vi.fn((_: string): boolean => false),
  preloadImage: vi.fn((_: string) => ({
    ready: Promise.resolve({ naturalWidth: 0, naturalHeight: 0 }),
    cancel: () => {},
  })),
}));

vi.mock("../../data/image", async (importOriginal) => {
  const real = await importOriginal<Record<string, unknown>>();
  return { ...real, imageReady, preloadImage };
});

import { createGalleryTestKit, durationMs } from "./galleryTestKit";

const kit = createGalleryTestKit({ imageReady, preloadImage });
const {
  URLS,
  X,
  CLIP,
  TALL_ART,
  TALL_CLIP,
  stubObserver,
  widenWatcher,
  widen,
  withSource,
  queue,
  neverSettles,
  mount,
  mainPic,
  onLayer,
} = kit;

afterEach(kit.reset);

describe("the card a finger carries", () => {
  // The settle is a WAAPI animation and happy-dom has none, so the recorder keeps the frames it was
  // asked for and the test rings the end of it by hand. A move asks for two: the card slides and the
  // box opens. One `end()` answers both, the way the browser ends them together.
  let frames: { from: string; to: string }[] = [];
  let sizes: { from: string; to: string }[] = [];
  let end: () => void = () => {};
  let cancelled = 0;
  let owed: (() => void)[] = [];
  const realAnimate = Element.prototype.animate;

  beforeEach(() => {
    frames = [];
    sizes = [];
    cancelled = 0;
    owed = [];
    end = () => {
      for (const done of owed.splice(0)) done();
    };
    // Only this element method is put back afterwards: the file's own mocks are shared with the
    // tests beside it, and a broad restore would take their bodies away.
    Element.prototype.animate = vi.fn((keys: unknown) => {
      const drawn = keys as { transform?: string; height?: string }[];
      if (drawn[0].transform !== undefined) {
        frames.push({ from: drawn[0].transform, to: drawn[1].transform ?? "" });
      }
      if (drawn[0].height !== undefined) {
        sizes.push({ from: drawn[0].height, to: drawn[1].height ?? "" });
      }
      const finished = new Promise<void>((resolve) => {
        owed.push(resolve);
      });
      return {
        finished,
        cancel: () => {
          cancelled += 1;
        },
      } as unknown as Animation;
    }) as unknown as typeof Element.prototype.animate;
  });
  afterEach(() => {
    Element.prototype.animate = realAnimate;
  });

  // happy-dom has no pointer events, so a finger is a mouse event told what it is.
  const finger = (
    el: EventTarget,
    type: string,
    x: number,
    y = 0,
    pointerId = 1,
  ): void => {
    const event = new MouseEvent(type, {
      clientX: x,
      clientY: y,
      bubbles: true,
    });
    Object.defineProperty(event, "pointerType", { value: "touch" });
    Object.defineProperty(event, "pointerId", { value: pointerId });
    el.dispatchEvent(event);
  };

  const card = (host: HTMLElement): HTMLElement =>
    host.querySelector<HTMLElement>(".pic-card")!;
  const live = (host: HTMLElement): HTMLElement =>
    host.querySelector<HTMLElement>(".pic-live")!;
  const beside = (host: HTMLElement): HTMLElement | null =>
    card(host).querySelector<HTMLElement>(".pic-beside");

  it("keeps the mark on the square the finger carries out", () => {
    createXGallery().arrived(X);
    imageReady.mockReturnValue(true);
    createXGallery().refused(X);
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({
      index,
      setIndex,
      images: [X, URLS[1]],
    });
    expect(host.textContent, "the mark is up before the drag").toContain(
      tr("picture.xRefused"),
    );
    carry(host, -60);
    expect(
      beside(host)?.textContent,
      "the mark and its words ride on the square moving out",
    ).toContain(tr("picture.xRefusedNote"));
    done();
  });

  it("drops the old mark without a fade while the card moves", () => {
    createXGallery().arrived(X);
    imageReady.mockReturnValue(true);
    createXGallery().refused(X);
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({
      index,
      setIndex,
      images: [X, URLS[1]],
    });
    const markLayer = () =>
      [
        ...card(host).querySelectorAll<HTMLElement>(
          ".pic-box [class*='transition-opacity']",
        ),
      ].find((el) => el.textContent?.includes(tr("picture.xRefused")));
    expect(durationMs(markLayer())).toBe(PICTURE_FADE_MS);
    carry(host, -60);
    expect(markLayer()?.style.opacity).toBe("0");
    expect(durationMs(markLayer())).toBe(0);
    done();
  });

  // An X square that is marked keeps the mark while the finger carries it in, instead of
  // showing an empty surface and letting the mark appear after the drag lands.
  it("keeps the mark on an incoming X square while the finger carries it in", async () => {
    const X2 = "https://pbs.twimg.com/media/Xyz123.jpg?format=jpg&name=medium";
    createXGallery().arrived(X);
    imageReady.mockImplementation((src: string) => src !== X && src !== X2);
    createXGallery().refused(X);
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({
      index,
      setIndex,
      images: [X, X2],
      gap: () => 16,
    });
    carry(host, -20);
    await Promise.resolve();
    const main = host.querySelector<HTMLElement>(".pic-box")!;
    const empty = [...main.children].find(
      (el) =>
        el.tagName === "DIV" &&
        el.classList.contains("bg-surface") &&
        !el.classList.contains("transition-opacity"),
    );
    expect(empty, "no empty square covers the mark").toBeUndefined();
    const mark = [
      ...main.querySelectorAll<HTMLElement>("[class*='transition-opacity']"),
    ].find((el) => el.textContent?.includes(tr("picture.xRefused")));
    expect(mark, "the incoming X square shows the mark").not.toBeNull();
    expect(mark!.style.opacity, "the mark is up").toBe("1");
    done();
  });

  it("shows no picture while the incoming square has none", () => {
    createXGallery().arrived(X);
    imageReady.mockImplementation((src: string) => src === URLS[0]);
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({
      index,
      setIndex,
      images: [URLS[0], URLS[1]],
    });
    carry(host, -60);
    expect(
      mainPic(host)!.style.visibility,
      "the carried picture is hidden",
    ).toBe("hidden");
    expect(mainPic(host)!.src, "the empty square took the card").toBe(URLS[1]);
    expect(
      beside(host)!.querySelector("img"),
      "the square under the finger keeps its own picture",
    ).not.toBeNull();
    expect(
      card(host).querySelectorAll("img"),
      "the overlay adds no second picture",
    ).toHaveLength(2);
    expect(card(host).querySelector(".spinner")).not.toBeNull();
    release(host);
    expect(
      mainPic(host)!.getAttribute("src"),
      "the old bitmap stays cleared after the card lands",
    ).toBeNull();
    expect(
      card(host).querySelector(".spinner"),
      "the wait stays",
    ).not.toBeNull();
    done();
  });

  it("lets the mark replace the spinner after a swipe to X", () => {
    vi.useFakeTimers();
    createXGallery().arrived(X);
    imageReady.mockImplementation((src: string) => src === URLS[0]);
    preloadImage.mockImplementation(neverSettles);
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({
      index,
      setIndex,
      images: [URLS[0], X],
    });
    carry(host, -60);
    const dim = onLayer(host.querySelector(".spinner")!);
    expect(dim.style.opacity, "the wait starts").toBe("1");
    vi.advanceTimersByTime(X_STALL_MS);
    expect(host.textContent, "X's answer is on the card").toContain(
      tr("picture.xBlocked"),
    );
    expect(dim.style.opacity, "the wait is over").toBe("0");
    done();
    vi.useRealTimers();
  });

  it("restores the picture element when a strip thumb is picked", () => {
    createXGallery().arrived(X);
    imageReady.mockImplementation((src: string) => src === URLS[0]);
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({
      index,
      setIndex,
      images: [URLS[0], URLS[1]],
    });
    carry(host, -60);
    release(host);
    expect(mainPic(host)!.getAttribute("src")).toBeNull();
    host.querySelector<HTMLButtonElement>('[data-thumb="1"]')!.click();
    expect(mainPic(host)!.getAttribute("src")).toBe(URLS[1]);
    done();
  });

  it("keeps an empty card and a spinner instead of the other square's picture", () => {
    createXGallery().arrived(X);
    imageReady.mockReturnValue(true);
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({
      index,
      setIndex,
      images: [X, URLS[1]],
    });
    imageReady.mockImplementation((src: string) => src !== X);
    carry(host, -60);
    expect(beside(host)!.querySelector("img")).toBeNull();
    expect(beside(host)!.querySelector(".spinner")).not.toBeNull();
    expect(mainPic(host)!.src, "the incoming square took the card").toBe(
      URLS[1],
    );
    expect(
      mainPic(host)!.style.visibility,
      "the incoming square has pixels of its own",
    ).toBe("visible");
    done();
  });

  const two = () => {
    // A card only stands once its picture is on it, so the mock reports both squares as held.
    imageReady.mockReturnValue(true);
    const [index, setIndex] = createSignal(0);
    const one = mount({ index, setIndex, gap: () => 16 });
    return { ...one, index };
  };

  const carry = (host: HTMLElement, dx: number, dy = 0): void => {
    finger(card(host), "pointerdown", 200);
    finger(card(host), "pointermove", 200 + dx, dy);
  };

  const release = (host: HTMLElement): void => {
    finger(card(host), "pointerup", 200);
  };

  it("keeps the video frame on the card that was playing", async () => {
    imageReady.mockReturnValue(true);
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({
      index,
      setIndex,
      video: () => CLIP,
      gap: () => 16,
    });
    host.querySelector<HTMLButtonElement>(".pic-box button")!.click();
    const frame = host.querySelector("iframe")!;
    frame.dispatchEvent(new Event("load"));
    carry(host, -20);
    await Promise.resolve();
    expect(host.querySelector("iframe"), "the frame is not rebuilt").toBe(
      frame,
    );
    expect(
      onLayer(frame).style.transform,
      "the frame rides on the card that was playing",
    ).toBe(`translateX(${sideOf(-1, 32)})`);
    expect(onLayer(frame).style.opacity, "the frame stays drawn").toBe("1");
    expect(
      host.querySelector(".pic-box")!.classList.contains("clip-up"),
      "the player keeps its own gesture area",
    ).toBe(true);
    release(host);
    await Promise.resolve();
    expect(
      host.querySelector("iframe"),
      "the frame stays through the slide",
    ).toBe(frame);
    done();
  });

  // A card that comes back rides the height from the finger's position to the origin square.
  it("rides the height back to the origin with the finger", async () => {
    stubObserver();
    imageReady.mockReturnValue(false);
    const jobs = queue();
    const [index, setIndex] = createSignal(1);
    const { host, done } = mount({
      index,
      setIndex,
      images: [URLS[0], URLS[1], URLS[2]],
      gap: () => 16,
      maxH: 900,
    });
    jobs.get(URLS[1])?.settle();
    await vi.waitFor(() => expect(mainPic(host)).not.toBeNull());
    const pic = mainPic(host)!;
    widen(pic.parentElement!, 300);
    withSource(pic, 1000, 500);
    widenWatcher(pic)();
    await vi.waitFor(() => expect(pic.style.height).toBe("150px"));
    // Drag right from B to reveal A, whose shape is 1000x1500 -> 450.
    carry(host, 20);
    await Promise.resolve();
    jobs
      .get(URLS[0])!
      .settle({ naturalWidth: 1000, naturalHeight: 1500 } as HTMLImageElement);
    await vi.waitFor(() => expect(pic.src).toBe(URLS[0]));
    await new Promise((resolve) => setTimeout(resolve, 150));
    finger(card(host), "pointermove", 230);
    release(host);
    await Promise.resolve();
    expect(sizes).toHaveLength(1);
    expect(sizes[0].to).toBe("150px");
    expect(Number.parseFloat(sizes[0].from)).toBeCloseTo(177.108, 2);
    done();
  });

  // The incoming square keeps its own picture while the card returns. The main picture has
  // already switched to the square the card is going back to, so the incoming one rides over it.
  it("keeps the incoming picture over the card while it returns", async () => {
    stubObserver();
    imageReady.mockReturnValue(false);
    const jobs = queue();
    const [index, setIndex] = createSignal(1);
    const { host, done } = mount({
      index,
      setIndex,
      images: [URLS[0], URLS[1], URLS[2]],
      gap: () => 16,
    });
    jobs.get(URLS[1])?.settle();
    await vi.waitFor(() => expect(mainPic(host)).not.toBeNull());
    const pic = mainPic(host)!;
    pic.dispatchEvent(new Event("load"));
    widen(pic.parentElement!, 300);
    widenWatcher(pic)();
    // Drag right from B to reveal A. The last sample pair is slow, so the card comes back.
    carry(host, 20);
    await Promise.resolve();
    jobs
      .get(URLS[0])!
      .settle({ naturalWidth: 1000, naturalHeight: 1500 } as HTMLImageElement);
    await vi.waitFor(() => expect(pic.src).toBe(URLS[0]));
    pic.dispatchEvent(new Event("load"));
    await new Promise((resolve) => setTimeout(resolve, 150));
    finger(card(host), "pointermove", 230);
    release(host);
    await Promise.resolve();
    const box = host.querySelector(".pic-box")!;
    const imgs = [...box.querySelectorAll("img")];
    expect(imgs[0].getAttribute("src"), "the main picture is the origin").toBe(
      URLS[1],
    );
    expect(
      imgs[1].getAttribute("src"),
      "the overlay is the incoming picture",
    ).toBe(URLS[0]);
    const incoming = host.querySelector<HTMLImageElement>(
      ".pic-box img[aria-hidden='true']",
    );
    expect(
      incoming,
      "the incoming picture rides over the origin",
    ).not.toBeNull();
    expect(
      incoming!.getAttribute("src"),
      "the overlay keeps the incoming picture",
    ).toBe(URLS[0]);
    expect(
      beside(host)!.querySelector("img")!.getAttribute("src"),
      "the origin square keeps its own picture",
    ).toBe(URLS[1]);
    end();
    await Promise.resolve();
    expect(
      host.querySelector(".pic-box img[aria-hidden='true']"),
      "the overlay leaves once the card lands",
    ).toBeNull();
    done();
  });

  // A clip that has left its square stops, and the next visit starts on its cover again.
  it("stops a playing clip once the drag lands on the next square and forgets the frame", async () => {
    imageReady.mockReturnValue(true);
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({
      index,
      setIndex,
      video: () => CLIP,
      gap: () => 16,
    });
    host.querySelector<HTMLButtonElement>(".pic-box button")!.click();
    const frame = host.querySelector("iframe")!;
    frame.dispatchEvent(new Event("load"));
    carry(host, -20);
    await Promise.resolve();
    release(host);
    end();
    await Promise.resolve();
    expect(host.querySelector("iframe"), "the clip stopped").toBeNull();
    // Drag back to the clip: the old frame is forgotten, so the cover waits for a tap.
    carry(host, 20);
    await Promise.resolve();
    expect(
      host.querySelector("iframe"),
      "no frame while the clip comes in",
    ).toBeNull();
    expect(
      host.querySelector(".pic-box button"),
      "the cover waits for a tap",
    ).not.toBeNull();
    release(host);
    end();
    await Promise.resolve();
    expect(
      host.querySelector("iframe"),
      "the clip waits for its own tap",
    ).toBeNull();
    done();
  });

  // The cover's play button belongs to the clip's square, so it rides with the clip layer over the
  // card that holds the clip instead of staying on the incoming picture.
  it("keeps the cover's play button on the clip's square through a drag away", async () => {
    imageReady.mockReturnValue(true);
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({
      index,
      setIndex,
      video: () => CLIP,
      gap: () => 16,
    });
    const face = host.querySelector<HTMLButtonElement>(".pic-box button")!;
    carry(host, -20);
    await Promise.resolve();
    expect(face.style.transform).toBe(`translateX(${sideOf(-1, 32)})`);
    done();
  });

  // The clip layer is inside the card that carries the incoming square, so that card has to stand
  // above the square left behind. Otherwise the beside card paints over the translated player.
  it("stands the card carrying the clip above the square left behind", async () => {
    imageReady.mockReturnValue(true);
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({
      index,
      setIndex,
      video: () => CLIP,
      gap: () => 16,
    });
    host.querySelector<HTMLButtonElement>(".pic-box button")!.click();
    const frame = host.querySelector("iframe")!;
    frame.dispatchEvent(new Event("load"));
    carry(host, -20);
    await Promise.resolve();
    expect(live(host).style.position).toBe("relative");
    expect(live(host).style.zIndex).toBe("1");
    done();
  });

  // The play button belongs to the clip's square. Once the clip is no longer the card's square, the
  // button leaves at once instead of fading out over the picture the card has become.
  it("hides the cover's play button without a fade when the clip leaves the card", async () => {
    imageReady.mockReturnValue(true);
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({
      index,
      setIndex,
      video: () => CLIP,
      gap: () => 16,
    });
    const face = host.querySelector<HTMLElement>(".pic-box button")!;
    expect(face.style.opacity).toBe("1");
    expect(durationMs(face)).toBe(PICTURE_FADE_MS);
    carry(host, -20);
    await Promise.resolve();
    release(host);
    end();
    await Promise.resolve();
    expect(face.style.opacity).toBe("0");
    expect(durationMs(face)).toBe(0);
    done();
  });

  // A turn toward the cover opens the box from the picture's height toward the frame's height with
  // the finger. Reading the cover's own wide shape would open the card short and stretch it when
  // the player's frame arrives.
  it("opens toward the frame's height while a swipe brings the cover in", async () => {
    stubObserver();
    imageReady.mockReturnValue(true);
    const width = vi
      .spyOn(HTMLElement.prototype, "clientWidth", "get")
      .mockReturnValue(TALL_ART);
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({
      index,
      setIndex,
      images: [URLS[0]],
      video: () => CLIP,
      videoAfter: () => 1,
      clipMaxH: TALL_CLIP,
    });
    const pic = mainPic(host)!;
    withSource(pic, 1000, 500);
    widenWatcher(pic)();
    await vi.waitFor(() => expect(pic.style.height).toBe("164px"));
    carry(host, -100);
    await Promise.resolve();
    expect(
      Number.parseFloat(pic.style.height),
      "the cover opens toward the frame's height with the finger",
    ).toBeCloseTo(164 + (583 - 164) * (100 / TALL_ART));
    width.mockRestore();
    done();
  });

  // The height at the start of a move belongs to that move. A second drag toward the same square
  // after the card has been resized must not ride back to the height the first drag started from.
  it("takes the height again when the same square is picked up twice", async () => {
    stubObserver();
    imageReady.mockReturnValue(true);
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({ index, setIndex, gap: () => 16, maxH: 900 });
    const pic = mainPic(host)!;
    widen(pic.parentElement!, 300);
    withSource(pic, 1000, 500);
    widenWatcher(pic)();
    await vi.waitFor(() => expect(pic.style.height).toBe("150px"));
    const bounce = async () => {
      carry(host, -60);
      await Promise.resolve();
      finger(card(host), "pointermove", 160);
      await new Promise((resolve) => setTimeout(resolve, 150));
      finger(card(host), "pointermove", 170);
      release(host);
      await Promise.resolve();
      end();
      await Promise.resolve();
    };
    await bounce();
    widen(pic.parentElement!, 400);
    widenWatcher(pic)();
    await vi.waitFor(() => expect(pic.style.height).toBe("200px"));
    await bounce();
    expect(pic.style.height).toBe("200px");
    done();
  });

  // The clip's own square keeps the player's height through a move that comes back. The cover's
  // shape only says how to draw the picture inside it; it never sets the box the reader stands in.
  it("holds the frame's height when a drag from the clip comes back", async () => {
    stubObserver();
    imageReady.mockReturnValue(true);
    const width = vi
      .spyOn(HTMLElement.prototype, "clientWidth", "get")
      .mockReturnValue(TALL_ART);
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({
      index,
      setIndex,
      images: [URLS[0]],
      video: () => CLIP,
      videoAfter: () => 0,
      clipMaxH: TALL_CLIP,
    });
    const pic = mainPic(host)!;
    withSource(pic, 1000, 500);
    widenWatcher(pic)();
    await vi.waitFor(() => expect(pic.style.height).toBe("583px"));
    carry(host, -100);
    await Promise.resolve();
    finger(card(host), "pointermove", 190);
    await new Promise((resolve) => setTimeout(resolve, 150));
    finger(card(host), "pointermove", 180);
    release(host);
    await Promise.resolve();
    end();
    await Promise.resolve();
    const pill = host.querySelector<HTMLElement>('[role="status"]')!;
    expect(
      pill.textContent?.trim().endsWith("1 / 2"),
      "the page stayed on the clip",
    ).toBe(true);
    expect(pic.style.height, "the frame stayed tall").toBe("583px");
    const slide = sizes.at(-1)!;
    expect(
      Number.parseFloat(slide.from),
      "the slide starts from the frame that was on screen",
    ).toBeGreaterThan(400);
    expect(slide.to, "the slide ends on that frame").toBe("583px");
    width.mockRestore();
    done();
  });

  // A turn away from the clip opens the box toward the picture's own height with the finger, then
  // lands on that height. The slide's destination is separate from the height the drag holds.
  it("lands on the picture's height after a swipe leaves the clip", async () => {
    stubObserver();
    imageReady.mockReturnValue(true);
    const width = vi
      .spyOn(HTMLElement.prototype, "clientWidth", "get")
      .mockReturnValue(TALL_ART);
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({
      index,
      setIndex,
      images: [URLS[0]],
      video: () => CLIP,
      videoAfter: () => 0,
      clipMaxH: TALL_CLIP,
    });
    const pic = mainPic(host)!;
    withSource(pic, 1000, 500);
    widenWatcher(pic)();
    await vi.waitFor(() => expect(pic.style.height).toBe("583px"));
    carry(host, -120);
    await Promise.resolve();
    expect(
      Number.parseFloat(pic.style.height),
      "the frame opens toward the picture's height during the drag",
    ).toBeCloseTo(583 - (583 - 164) * (120 / TALL_ART));
    release(host);
    end();
    await Promise.resolve();
    expect(pic.style.height, "the turn lands on the picture").toBe("164px");
    width.mockRestore();
    done();
  });

  // A finger that starts on the cover keeps the button under it. Removing the button as the card
  // carries the next square in makes some browsers let go of the touch halfway through.
  it("keeps the cover's button through a drag away from the clip", () => {
    imageReady.mockReturnValue(true);
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({
      index,
      setIndex,
      images: [URLS[0]],
      video: () => CLIP,
      videoAfter: () => 0,
    });
    const face = host.querySelector<HTMLButtonElement>(".pic-box button")!;
    expect(face, "the cover takes a tap").not.toBeNull();
    face.dataset.held = "finger";
    carry(host, -60);
    expect(
      host.querySelector('.pic-box button[data-held="finger"]'),
      "the finger still holds the same element",
    ).toBe(face);
    done();
  });

  it("carries the box and the counter in one card", () => {
    const { host, done } = two();
    expect(card(host).contains(host.querySelector(".pic-box")!)).toBe(true);
    expect(card(host).contains(host.querySelector('[role="status"]')!)).toBe(
      true,
    );
    done();
  });

  // The picture the card carries is the square the card is carrying to. A card drawn with the
  // picture left behind shows it for the whole slide and jumps again when the fetch lands.
  it("hands the carried card the picture it is carrying", () => {
    const jobs = queue();
    const { host, index, done } = two();
    carry(host, -60);
    release(host);
    expect(index()).toBe(1);
    expect(mainPic(host)!.src).toBe(URLS[1]);
    expect(
      host.querySelectorAll("img.object-contain").length,
      "and no second layer fades in over it",
    ).toBeLessThanOrEqual(2);
    jobs.get(URLS[1])?.settle();
    done();
  });

  it("keeps the strip out of the card that moves", () => {
    const { host, done } = two();
    const strip = host.querySelector<HTMLDivElement>(".overflow-x-auto")!;
    expect(
      strip.querySelector("img"),
      "the thumbnails stand below",
    ).not.toBeNull();
    expect(card(host).contains(strip)).toBe(false);
    const where = strip.getAttribute("style");
    carry(host, -60);
    expect(card(host).style.transform).not.toBe("");
    expect(strip.getAttribute("style"), "the strip stands where it is").toBe(
      where,
    );
    done();
  });

  // The pair is chosen once, as the neighbour comes into the move: the card the finger holds takes
  // the square riding in, and the square left behind stands where the card was.
  it("puts each square in its place as the neighbour comes into the move", async () => {
    const { host, done } = two();
    carry(host, -60);
    await Promise.resolve();
    expect(live(host).style.transform).toBe(`translateX(${sideOf(1, 32)})`);
    expect(
      mainPic(host)!.src,
      "the card is already the page it is becoming",
    ).toBe(URLS[1]);
    expect(beside(host)!.style.left).toBe("0%");
    expect(beside(host)!.querySelector("img")!.src).toBe(URLS[0]);
    done();
  });

  // A release starts a slide over pictures that are already the right ones. A card repainted by the
  // decision shows the square left behind for the length of that repaint.
  // The box opens between the two squares' heights in step with the finger: a drag that goes a
  // third of the way opens it a third. Both cards stand in that one height, and each picture is
  // contained by it.
  it("opens the box between the two squares in step with the drag", async () => {
    stubObserver();
    imageReady.mockReturnValue(false);
    const jobs = queue();
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({ index, setIndex, gap: () => 16, maxH: 900 });
    jobs.get(URLS[0])?.settle();
    await vi.waitFor(() => expect(mainPic(host)).not.toBeNull());
    // The height the box stands at is written on the picture that stands in it.
    const pic = mainPic(host)!;
    widen(pic.parentElement!, 300);
    withSource(pic, 1000, 500);
    widenWatcher(pic)();
    await vi.waitFor(() => expect(pic.style.height).toBe("150px"));
    carry(host, -120);
    await Promise.resolve();
    jobs
      .get(URLS[1])!
      .settle({ naturalWidth: 1000, naturalHeight: 1500 } as HTMLImageElement);
    await vi.waitFor(() => expect(pic.src).toBe(URLS[1]));
    // A step is the card's width plus the space two cards keep, so the drag has gone this far.
    const step = 300 + 32;
    expect(
      Number.parseFloat(pic.style.height),
      "a third of the way from 150 to 450",
    ).toBeCloseTo(150 + (450 - 150) * (120 / step), 1);
    release(host);
    expect(
      host.querySelector('[role="status"]')!.textContent,
      "the page moved",
    ).toContain("2 /");
    end();
    await Promise.resolve();
    await vi.waitFor(() => expect(pic.style.height).toBe("450px"));
    done();
  });

  // The height a finger drives must be painted as it is driven: an eased height trails the move,
  // and the slide would then start from a height that the reader is not looking at.
  it("takes the height off its transition while the card is in hand", async () => {
    stubObserver();
    imageReady.mockReturnValue(false);
    const jobs = queue();
    const { host, done } = mount({
      index: () => 0,
      setIndex: () => {},
      gap: () => 16,
      maxH: 900,
    });
    jobs.get(URLS[0])?.settle();
    await vi.waitFor(() => expect(mainPic(host)).not.toBeNull());
    const pic = mainPic(host)!;
    widen(pic.parentElement!, 300);
    withSource(pic, 1000, 500);
    widenWatcher(pic)();
    await vi.waitFor(() => expect(pic.style.height).toBe("150px"));
    carry(host, -120);
    expect(
      pic.style.transition,
      "the square riding in has no shape yet, so the height keeps its easing",
    ).toContain("height");
    jobs
      .get(URLS[1])!
      .settle({ naturalWidth: 1000, naturalHeight: 1500 } as HTMLImageElement);
    await vi.waitFor(() => expect(pic.src).toBe(URLS[1]));
    expect(
      pic.style.transition,
      "both shapes are known, so the finger owns the height",
    ).not.toContain("height");
    release(host);
    expect(pic.style.transition).not.toContain("height");
    done();
  });

  // A thumbnail is a request for a page, not a card in hand: the strip keeps the crossfade it always
  // had, and the height eases to the new square on its own.
  it("switches with the fade when a thumbnail is picked", () => {
    imageReady.mockReturnValue(true);
    const { host, index, done } = two();
    expect(mainPic(host)!.style.transition).toContain("height");
    host
      .querySelector<HTMLElement>('[data-thumb="1"]')!
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(index(), "the page moved").toBe(1);
    expect(
      host.querySelector(".pic-beside"),
      "no card rides beside a picked page",
    ).toBeNull();
    expect(
      mainPic(host)!.style.transition,
      "the height keeps its own easing",
    ).toContain("height");
    done();
  });

  // Two squares in the move, two places to read. Only one of them is a live region, or the same turn
  // would be spoken twice.
  it("names both squares while the finger is carrying one", async () => {
    const { host, done } = two();
    carry(host, -60);
    await Promise.resolve();
    const pills = [...host.querySelectorAll<HTMLElement>(".pic-pill")];
    // The square on screen is the one the finger is carrying, and the square riding in names itself.
    expect(pills[0]?.textContent?.trim().endsWith("2 / 2")).toBe(true);
    expect(pills[1]?.textContent?.trim()).toBe("1 / 2");
    expect(
      pills.filter((one) => one.getAttribute("role") === "status").length,
    ).toBe(1);
    expect(pills[1].getAttribute("aria-hidden")).toBe("true");
    done();
  });

  // Where a move ends on a square whose shape is still unknown, the box keeps the height the move
  // came from. The picture arriving is that square taking its stand, and the reader watched the box
  // follow the finger to it: the same height run through the easing looks like the card going back.
  it("paints the height a square takes when its picture arrives after the turn", async () => {
    stubObserver();
    // The second square is in memory but was never measured. The move has nothing to blend to.
    imageReady.mockImplementation((url: unknown) => url === URLS[1]);
    const jobs = queue();
    reduceMotion(false);
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({ index, setIndex, gap: () => 16, maxH: 900 });
    jobs.get(URLS[0])?.settle();
    await vi.waitFor(() => expect(mainPic(host)).not.toBeNull());
    const pic = mainPic(host)!;
    widen(pic.parentElement!, 300);
    withSource(pic, 1000, 500);
    widenWatcher(pic)();
    await vi.waitFor(() => expect(pic.style.height).toBe("150px"));
    carry(host, -120);
    release(host);
    end();
    await Promise.resolve();
    const pill = host.querySelector<HTMLElement>(".pic-pill")!;
    expect(pill.textContent?.trim().endsWith("2 / 2"), "the page turned").toBe(
      true,
    );
    withSource(pic, 1000, 1500);
    pic.dispatchEvent(new Event("load"));
    expect(
      pic.style.transition,
      "the stand is painted, not run through the easing",
    ).toBe("none");
    expect(
      pic.style.height,
      "the box stands where the new picture stands",
    ).toBe("450px");
    done();
  });

  // A card that comes back never left its page: the page's own picture is asked for while the card
  // is still moving. Asking for it once the slide ended makes it a switch, and a switch fades.
  it("carries the page's own picture the whole way back", async () => {
    stubObserver();
    imageReady.mockReturnValue(false);
    const jobs = queue();
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({ index, setIndex, gap: () => 16, maxH: 900 });
    jobs.get(URLS[0])?.settle();
    await vi.waitFor(() => expect(mainPic(host)).not.toBeNull());
    const pic = mainPic(host)!;
    widen(pic.parentElement!, 300);
    withSource(pic, 1000, 500);
    widenWatcher(pic)();
    await vi.waitFor(() => expect(pic.style.height).toBe("150px"));
    // A sixth of a box of 300 is short of the quarter a turn needs.
    carry(host, -60);
    await Promise.resolve();
    jobs
      .get(URLS[1])!
      .settle({ naturalWidth: 1000, naturalHeight: 1500 } as HTMLImageElement);
    await vi.waitFor(() => expect(pic.src).toBe(URLS[1]));
    // The tail comes back with the finger, and rests there. Speed needs a real span of time: two
    // samples a fraction of a millisecond apart measure the clock, not the finger.
    finger(card(host), "pointermove", 160);
    await new Promise((resolve) => setTimeout(resolve, 150));
    finger(card(host), "pointermove", 170);
    release(host);
    await Promise.resolve();
    expect(
      pic.src,
      "the card is already wearing the page's own picture again",
    ).toBe(URLS[0]);
    // The wait is over: the layer that answers it stays out of the way, and no fade is started
    // under the card.
    jobs.get(URLS[0])?.settle();
    await Promise.resolve();
    for (const one of [...host.querySelectorAll(".pic-box img")]) {
      if (one === pic) continue;
      expect(
        (one.parentElement as HTMLElement).style.opacity,
        "nothing fades in over a card that came back",
      ).not.toBe("1");
    }
    end();
    await Promise.resolve();
    const pill = host.querySelector<HTMLElement>('[role="status"]')!;
    expect(pill.textContent?.trim().endsWith("1 / 2"), "the page stayed").toBe(
      true,
    );
    done();
  });

  // A move starts from the height the box stands at, and covers the distance the finger travelled.
  // A small move is a small part of the way, not the other square's height already.
  it("opens the box a little for a little drag", async () => {
    stubObserver();
    imageReady.mockReturnValue(false);
    const jobs = queue();
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({ index, setIndex, gap: () => 16, maxH: 900 });
    jobs.get(URLS[0])?.settle();
    await vi.waitFor(() => expect(mainPic(host)).not.toBeNull());
    const pic = mainPic(host)!;
    widen(pic.parentElement!, 300);
    withSource(pic, 1000, 500);
    widenWatcher(pic)();
    await vi.waitFor(() => expect(pic.style.height).toBe("150px"));
    carry(host, -20);
    await Promise.resolve();
    jobs
      .get(URLS[1])!
      .settle({ naturalWidth: 1000, naturalHeight: 1500 } as HTMLImageElement);
    await vi.waitFor(() => expect(pic.src).toBe(URLS[1]));
    const step = 300 + 32;
    const at = Number.parseFloat(pic.style.height);
    expect(at, "a twentieth of the way from 150 to 450").toBeCloseTo(
      150 + (450 - 150) * (20 / step),
      1,
    );
    expect(
      at,
      "nowhere near the height the other square stands at",
    ).toBeLessThan(200);
    done();
  });

  it("changes nothing on the cards when the move decides to turn", async () => {
    const { host, index, done } = two();
    carry(host, -60);
    await Promise.resolve();
    const before = [
      live(host).style.transform,
      beside(host)!.style.left,
      mainPic(host)!.src,
      beside(host)!.querySelector("img")!.src,
    ];
    release(host);
    expect(index(), "the page changes with the decision").toBe(1);
    expect([
      live(host).style.transform,
      beside(host)!.style.left,
      mainPic(host)!.src,
      beside(host)!.querySelector("img")!.src,
    ]).toEqual(before);
    done();
  });

  it("brings the card back on screen when the settle ends", async () => {
    const { host, done } = two();
    reduceMotion(false);
    carry(host, -60);
    release(host);
    expect(frames.length, "the settle was asked for").toBe(1);
    end();
    await Promise.resolve();
    // The slide always rides; the height joins once both squares have a shape to stand at.
    expect(cancelled, "the held frame is let go").toBeGreaterThanOrEqual(1);
    expect(card(host).style.transform).toBe("translateX(0px)");
    expect(live(host).style.transform).toBe("translateX(0)");
    expect(beside(host), "no square rides beside a still card").toBeNull();
    done();
  });

  it("carries a step of the card plus the gap between them", () => {
    const { host, done } = two();
    reduceMotion(false);
    carry(host, -20);
    release(host);
    // The box measures nothing here, so a step is the gap alone. The move stays inside that step, so
    // the release is what hands the card to the next square.
    expect(frames[0]).toEqual({
      from: "translateX(-20px)",
      to: "translateX(-32px)",
    });
    done();
  });

  it("settles the card in place when the reader asks for less motion", () => {
    const { host, index, done } = two();
    reduceMotion(true);
    carry(host, -60);
    release(host);
    expect(index(), "the page still turns").toBe(1);
    expect(frames.length, "no frame is drawn").toBe(0);
    expect(card(host).style.transform).toBe("translateX(0px)");
    expect(live(host).style.transform).toBe("translateX(0)");
    done();
  });

  it("leaves the card alone while the finger moves down the page", () => {
    const { host, index, done } = two();
    carry(host, 10, 200);
    expect(beside(host)).toBeNull();
    expect(card(host).style.transform).toBe("translateX(0px)");
    release(host);
    expect(index()).toBe(0);
    done();
  });

  // The card's own non-passive listener is what answers a scroll the browser would start, so the
  // event has to carry the touch list a finger arrives with.
  const slide = (x: number, y = 0, fingers = 1): Event => {
    const event = new Event("touchmove", { bubbles: true, cancelable: true });
    Object.assign(event, {
      touches: Array.from({ length: fingers }, () => ({
        clientX: x,
        clientY: y,
      })),
    });
    return event;
  };

  it("keeps the page's scroll until the move turns horizontal", () => {
    const { host, done } = two();
    card(host).dispatchEvent(slide(140));
    finger(card(host), "pointerdown", 200);
    finger(card(host), "pointermove", 140);
    const during = slide(140);
    card(host).dispatchEvent(during);
    expect(during.defaultPrevented, "a card in hand keeps the axis").toBe(true);
    done();
  });

  it("hands the page a move that turns out to be vertical", () => {
    const { host, done } = two();
    finger(card(host), "pointerdown", 200);
    finger(card(host), "pointermove", 210, 200);
    const down = slide(210, 200);
    card(host).dispatchEvent(down);
    expect(down.defaultPrevented, "the page keeps a flick down the sheet").toBe(
      false,
    );
    done();
  });

  it("leaves a second finger to the browser", () => {
    const { host, done } = two();
    finger(card(host), "pointerdown", 200);
    finger(card(host), "pointermove", 140);
    const pinch = slide(140, 0, 2);
    card(host).dispatchEvent(pinch);
    expect(pinch.defaultPrevented, "a pinch still zooms the picture").toBe(
      false,
    );
    done();
  });

  it("gives the axis back when the finger lifts", () => {
    const { host, done } = two();
    carry(host, -60);
    release(host);
    const after = slide(140);
    card(host).dispatchEvent(after);
    expect(after.defaultPrevented, "no listener is left behind").toBe(false);
    done();
  });
});

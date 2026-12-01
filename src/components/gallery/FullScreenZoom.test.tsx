// The zoom has one hard rule: the whole picture may arrive at any moment, and the view must not
// move. That holds because Panzoom drives the wrapper that both layers sit in.
//
// This file replaces Panzoom. It decides which element gets the transform, and the fake writes that
// transform onto whatever element the component passes in, so a binding to the picture puts the
// transform on the wrong element. The real library measures layout that a test environment does not
// provide.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSignal, untrack } from "solid-js";
import { render } from "solid-js/web";
import { reduceMotion } from "../../testSetup";
import { createXGallery, X_STALL_MS } from "../../stores/xReachStore";
import { tr } from "../../i18n";
import type { DebutVideo } from "../../data/debuts";
import { sideOf } from "./swipeMath";

const bound = vi.hoisted(() => [] as string[]);
const destroyed = vi.hoisted(() => [] as string[]);
const downs = vi.hoisted(() => [] as string[]);
// Every focal zoom the view asks for, with the point it was asked around.
const zooms = vi.hoisted(() => [] as { scale: number; x: number; y: number }[]);

vi.mock("@panzoom/panzoom", () => ({
  default: (elem: HTMLElement) => {
    bound.push(elem.className);
    elem.addEventListener("pointerdown", () => downs.push(elem.className));
    return {
      destroy: () => destroyed.push(elem.className),
      // The control that leaves the view asks the library to put the picture back where it started.
      reset: () => {
        elem.style.transform = "";
      },
      zoomIn: () => {},
      zoomOut: () => {},
      getScale: () => 2,
      // The library answers on the next frame, and the fake does too: a fake that answered at once
      // would hide a caller that looked too early.
      zoomWithWheel: () => {
        requestAnimationFrame(() => {
          elem.style.transform = "matrix(2, 0, 0, 2, 0, 0)";
        });
      },
      zoomToPoint: (
        scale: number,
        point: { clientX: number; clientY: number },
      ) => {
        zooms.push({ scale, x: point.clientX, y: point.clientY });
        requestAnimationFrame(() => {
          elem.style.transform = `matrix(${scale}, 0, 0, ${scale}, 0, 0)`;
        });
      },
    };
  },
}));

// What the browser already holds in memory. The viewer asks before it puts a wait on screen.
const ready = vi.hoisted(() => new Set<string>());

vi.mock("../../data/image", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../data/image")>()),
  imageReady: (src: string) => ready.has(src),
}));

const { FullScreenZoom } = await import("./FullScreenZoom");
const { DOUBLE_TAP_MS } = await import("../ui/tapGate");
const WAIT_LAYER_MS = 500;

const RESIZED =
  "https://bucket.invalid/a.jpg?sign=1&imageMogr2/thumbnail/1300x%3E";
const WHOLE = "https://bucket.invalid/a.jpg?sign=1";
const X = "https://pbs.twimg.com/media/AbcDef.jpg?format=jpg&name=medium";
const CLIP: DebutVideo = {
  bv: "BV1GJ411x7h7",
  cover: "https://i1.hdslb.com/bfs/archive/445b0ba5.jpg",
  seconds: 18,
};

// The cache question uses an Image object, which no test environment can load, so the fake answers
// as soon as the component sets its src. decode returns a promise, the way the browser's does.
class FakeImage {
  onload: (() => void) | null = null;
  decode = (): Promise<void> => Promise.resolve();
  private loaded = "";
  set src(value: string) {
    this.loaded = value;
    queueMicrotask(() => this.onload?.());
  }
  get src(): string {
    return this.loaded;
  }
}

class SilentImage extends FakeImage {
  set src(_value: string) {}
  get src(): string {
    return "";
  }
}

let disposeApp: (() => void) | undefined;
let host: HTMLDivElement;

function mount(
  props: {
    count?: number;
    index?: () => number;
    onStep?: (delta: number) => void;
    onClose?: () => void;
    clip?: DebutVideo;
    imageUrl?: string;
    urlAt?: (at: number) => string;
    fullAt?: (at: number) => string;
    clipAt?: (at: number) => DebutVideo | undefined;
  } = {},
): { container: HTMLDivElement; stage: HTMLElement } {
  host = document.createElement("div");
  document.body.appendChild(host);
  disposeApp = render(
    () => (
      <FullScreenZoom
        imageUrl={props.imageUrl ?? RESIZED}
        fullUrl={WHOLE}
        count={props.count ?? 1}
        index={props.index ?? (() => 0)}
        clip={props.clip}
        urlAt={props.urlAt}
        fullAt={props.fullAt}
        clipAt={props.clipAt}
        onStep={props.onStep ?? (() => {})}
        onClose={props.onClose ?? (() => {})}
      />
    ),
    host,
  );
  const container = host.querySelector(".fixed") as HTMLDivElement;
  return {
    container,
    stage: container.querySelector("div.relative") as HTMLElement,
  };
}

const zoomTrack = (container: HTMLElement): HTMLElement =>
  container.querySelector<HTMLElement>("[data-zoom-track]")!;

/** The rider holds the picture with this address. */
const zoomAside = (container: HTMLElement, src: string): HTMLElement =>
  [...container.querySelectorAll("img")].find(
    (img) => img.getAttribute("src") === src,
  )!.parentElement as HTMLElement;

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** The user zooms with the wheel, so that is how these tests get a transform to check. */
const wheel = (container: HTMLDivElement): void => {
  container.dispatchEvent(
    new WheelEvent("wheel", { deltaY: -240, bubbles: true, cancelable: true }),
  );
};

// A plain event is enough: the gate reads the target, the position, the time, and the kind of
// pointer. happy-dom has no `PointerEvent`, so the kind is written onto the event by hand.
function tapAt(
  el: HTMLElement,
  x: number,
  y: number,
  pointerType = "touch",
): void {
  for (const type of ["pointerdown", "pointerup"]) {
    const event = new MouseEvent(type, {
      bubbles: true,
      clientX: x,
      clientY: y,
    });
    Object.assign(event, { pointerType });
    el.dispatchEvent(event);
  }
}
const tap = (el: HTMLElement): void => tapAt(el, 40, 40);
// A tap is answered once the window a second one arrives in has passed.
const settled = () =>
  new Promise((resolve) => setTimeout(resolve, DOUBLE_TAP_MS + 10));
// The library writes the transform on the next frame, so a test looking at it waits for one.
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

beforeEach(() => {
  bound.length = 0;
  destroyed.length = 0;
  downs.length = 0;
  zooms.length = 0;
  ready.clear();
  vi.stubGlobal("Image", FakeImage);
});

afterEach(() => {
  disposeApp?.();
  host?.remove();
  vi.unstubAllGlobals();
});

describe("the whole picture arriving over the resized one", () => {
  it("keeps Panzoom's parent inside the moving layer", () => {
    const { container, stage } = mount();
    const moving = zoomTrack(container);
    expect(stage.parentElement).not.toBe(moving);
    expect(stage.parentElement?.parentElement).toBe(moving);
  });

  it("binds the wrapper that holds both layers", () => {
    mount();
    expect(bound).toEqual(["relative w-full h-full"]);
  });

  it("keeps the transform on the wrapper, and off both pictures", async () => {
    const { container, stage } = mount();
    wheel(container);
    await frame();
    expect(stage.style.transform).toBe("matrix(2, 0, 0, 2, 0, 0)");
    for (const img of stage.querySelectorAll("img"))
      expect(img.style.transform).toBe("");
  });

  it("leaves the view exactly where it was", async () => {
    const { container, stage } = mount();
    wheel(container);
    await frame();
    const before = stage.style.transform;
    await settle();
    expect(stage.querySelectorAll("img")).toHaveLength(2);
    expect(stage.style.transform).toBe(before);
  });

  // Both layers share one transform, so they have to be the same box: the same class on both.
  it("puts both layers in the same box", async () => {
    const { container } = mount();
    await settle();
    const classes = [...container.querySelectorAll("img")].map(
      (img) => img.className,
    );
    expect(classes).toHaveLength(2);
    for (const className of classes)
      expect(className).toContain(
        "absolute inset-0 w-full h-full object-contain",
      );
  });

  it("keeps the resized picture when the whole one never arrives", async () => {
    vi.stubGlobal("Image", SilentImage);
    const { container } = mount();
    await settle();
    await settle();
    const imgs = container.querySelectorAll("img");
    expect(imgs).toHaveLength(2);
    expect(imgs[0].getAttribute("src")).toBe(RESIZED);
    expect(imgs[1].getAttribute("src")).toBe(WHOLE);
    expect(imgs[1].style.opacity).toBe("0");
  });

  it("shows the full copy once the display element has decoded it", async () => {
    const { container } = mount();
    const full = [...container.querySelectorAll("img")].find(
      (img) => img.getAttribute("src") === WHOLE,
    )!;
    let decoded!: () => void;
    full.decode = () =>
      new Promise<void>((resolve) => {
        decoded = resolve;
      });
    expect(full.style.opacity).toBe("0");
    full.dispatchEvent(new Event("load"));
    expect(full.style.opacity).toBe("0");
    decoded();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(full.style.opacity).toBe("1");
  });
});

describe("one tap closing the viewer", () => {
  function mountWithClose(onClose: () => void): HTMLDivElement {
    return mount({ count: 1, index: () => 0, onClose }).container;
  }

  it("closes on a single tap", async () => {
    let closes = 0;
    tap(
      mountWithClose(() => {
        closes++;
      }),
    );
    expect(closes, "the view waits out a second tap before leaving").toBe(0);
    await settled();
    expect(closes).toBe(1);
  });

  // The magnifier is what asks for the view to close. Once the picture is bigger the cursor is the
  // hand, and a tap there belongs to the pan.
  it("leaves the view open when a tap lands on a zoomed picture", async () => {
    let closes = 0;
    const container = mountWithClose(() => {
      closes++;
    });
    wheel(container);
    expect(container.dataset.zoomed).toBe("");
    tap(container);
    await settled();
    expect(closes).toBe(0);
  });
});

describe("a double tap on the picture", () => {
  it("doubles the picture around the point it was tapped at", async () => {
    const { container } = mount();
    tapAt(container, 120, 80);
    tapAt(container, 120, 80);
    await settled();
    expect(zooms).toEqual([{ scale: 2, x: 120, y: 80 }]);
  });

  it("zooms while a page slide is still playing", async () => {
    const original = Element.prototype.animate;
    Element.prototype.animate = () =>
      ({
        finished: new Promise<void>(() => {}),
        cancel: () => {},
      }) as unknown as Animation;
    try {
      const steps: number[] = [];
      const { container } = mount({
        count: 3,
        index: () => 1,
        onStep: (delta) => steps.push(delta),
        urlAt: (i) => `${i}.jpg`,
      });
      Object.defineProperty(container, "clientWidth", {
        value: 400,
        configurable: true,
      });
      const drag = (type: string, x: number): void => {
        const event = new MouseEvent(type, {
          bubbles: true,
          cancelable: true,
          clientX: x,
          clientY: 80,
        });
        Object.assign(event, { pointerType: "touch", pointerId: 1 });
        container.dispatchEvent(event);
      };
      const tap = (x: number): void => {
        drag("pointerdown", x);
        drag("pointermove", x + 6);
        drag("pointerup", x + 6);
      };
      drag("pointerdown", 200);
      drag("pointermove", 80);
      drag("pointerup", 80);
      tap(120);
      tap(120);
      await settled();
      expect(zooms).toEqual([{ scale: 2, x: 120, y: 80 }]);
      expect(steps).toEqual([1]);
    } finally {
      Element.prototype.animate = original;
    }
  });

  it("keeps the view open through the tap that starts it", async () => {
    let closes = 0;
    const { container } = mount({
      onClose: () => {
        closes++;
      },
    });
    tapAt(container, 40, 40);
    tapAt(container, 40, 40);
    await settled();
    expect(closes).toBe(0);
  });

  it("takes a picture that is already bigger back to its fitted scale", async () => {
    const { container } = mount();
    wheel(container);
    tapAt(container, 40, 40);
    tapAt(container, 40, 40);
    await settled();
    expect(zooms.at(-1)?.scale).toBe(1);
  });

  // Two clicks of a cursor are two clicks at the same thing, so neither of them zooms and neither
  // waits for the other.
  it("leaves a cursor's double click alone", () => {
    let closes = 0;
    const { container } = mount({
      onClose: () => {
        closes++;
      },
    });
    tapAt(container, 40, 40, "mouse");
    expect(closes, "a cursor is answered at once").toBe(1);
    tapAt(container, 40, 40, "mouse");
    expect(zooms).toEqual([]);
  });
});

describe("the double tap easing to its new scale", () => {
  const ease = (stage: HTMLElement): string => stage.style.transition;

  it("carries the picture to its new scale", async () => {
    const { container, stage } = mount();
    tapAt(container, 40, 40);
    tapAt(container, 40, 40);
    await settled();
    await frame();
    expect(stage.style.transform).toBe("matrix(2, 0, 0, 2, 0, 0)");
    expect(ease(stage), "the move is drawn, not jumped").toContain(
      "transform 240ms",
    );
  });

  it("ends the move so a drag is not left to catch up with the finger", async () => {
    const { container, stage } = mount();
    tapAt(container, 40, 40);
    tapAt(container, 40, 40);
    await settled();
    // happy-dom's `TransitionEvent` carries no property name, so the handler's own read is written.
    const ended = new Event("transitionend");
    Object.assign(ended, { propertyName: "transform" });
    stage.dispatchEvent(ended);
    expect(ease(stage)).toBe("");
  });

  it("jumps to its new scale when the reader asked for less motion", async () => {
    reduceMotion();
    const { container, stage } = mount();
    tapAt(container, 40, 40);
    tapAt(container, 40, 40);
    await settled();
    await frame();
    expect(stage.style.transform).toBe("matrix(2, 0, 0, 2, 0, 0)");
    expect(ease(stage)).toBe("");
  });
});

describe("a page turned inside the viewer", () => {
  const dim = (container: HTMLElement): HTMLElement =>
    container.querySelector(".spinner")!.parentElement as HTMLElement;

  it("dims while the size the viewer asks for is on its way", () => {
    const { container } = mount();
    expect(dim(container).style.opacity).toBe("1");
    expect(dim(container).style.pointerEvents, "the wait takes no tap").toBe(
      "none",
    );
  });

  it("takes no dim for a picture already in memory", () => {
    ready.add(RESIZED);
    const { container } = mount();
    expect(dim(container).style.opacity).toBe("0");
  });

  // The spinner waits the dim out: a picture that arrives early would otherwise put two things on
  // screen for a frame.
  it("brings the spinner in after the dim", async () => {
    const { container } = mount();
    const spinner = container.querySelector(".spinner") as HTMLElement;
    expect(spinner.style.opacity, "not yet").toBe("0");
    await new Promise((resolve) => setTimeout(resolve, WAIT_LAYER_MS));
    expect(spinner.style.opacity).toBe("1");
  });

  it("stops waiting when the picture arrives", () => {
    const { container } = mount();
    container
      .querySelector("img")!
      .dispatchEvent(new Event("load", { bubbles: true }));
    expect(dim(container).style.opacity).toBe("0");
  });
});

describe("the overlay over the sheet it opens from", () => {
  it("out-ranks the sheet, whose z-[60] would otherwise cover it", () => {
    const { container } = mount();
    expect(container.className).toContain("z-[70]");
  });
});

describe("a control at its zoom limit", () => {
  it("lowers the whole control from the first frame", () => {
    const { container } = mount();
    const [zoomIn, zoomOut] = [...container.querySelectorAll("button.w-9")];
    expect((zoomOut as HTMLButtonElement).disabled).toBe(true);
    expect(zoomOut!.className).toContain("opacity-60");
    expect(zoomIn!.className).not.toContain("opacity-60");
  });
});

describe("the square that is a clip", () => {
  const frameOf = (container: HTMLElement): HTMLIFrameElement | null =>
    container.querySelector("iframe");
  const playCover = (container: HTMLElement): void => {
    container
      .querySelector<HTMLButtonElement>(
        `button[aria-label="${tr("detail.playDebut")}"]`,
      )!
      .click();
  };

  // Opening the view does not ask for the frame. The cover button does.
  it("waits for the cover tap before asking for the frame", () => {
    const { container } = mount({ clip: CLIP });
    expect(frameOf(container)).toBeNull();
    playCover(container);
    expect(frameOf(container)!.src).toContain("bvid=BV1GJ411x7h7");
  });

  // The cover is what the reader looked at last, and a frame arrives with nothing drawn in it.
  it("keeps the clip's own cover up until the frame draws", () => {
    const { container, stage } = mount({ clip: CLIP });
    playCover(container);
    expect(stage.querySelector("img")!.getAttribute("src")).toContain(
      "445b0ba5",
    );
    expect(frameOf(container)!.parentElement!.style.opacity).toBe("0");
  });

  // The square's own address is the cover, so there is no resized copy under a clip.
  it("leaves the resized picture out while the clip plays", () => {
    const { container } = mount({ clip: CLIP });
    expect(container.querySelector(`img[src="${RESIZED}"]`)).toBeNull();
  });

  // A cover is a picture until the frame draws. The frame is another page's document, so pinching
  // it belongs to the player once the frame is on screen.
  it("lets the cover zoom until the frame draws", () => {
    const { container } = mount({ clip: CLIP });
    expect(bound).toHaveLength(1);
    playCover(container);
    frameOf(container)!.dispatchEvent(new Event("load"));
    expect(destroyed).toHaveLength(1);
  });

  it("keeps the picture's cursor bands until the frame draws", () => {
    const { container } = mount({ clip: CLIP });
    expect(container.classList.contains("clip-up")).toBe(false);
    playCover(container);
    frameOf(container)!.dispatchEvent(new Event("load"));
    expect(container.classList.contains("clip-up")).toBe(true);
  });

  // There is no scale to change here.
  it("takes the zoom controls away from the clip", () => {
    const { container } = mount({ clip: CLIP });
    expect(
      container.querySelector(`button[title="${tr("zoom.in")}"]`),
    ).toBeNull();
  });

  // A tap on the player belongs to the player, and the view stays open.
  it("leaves the taps inside the frame to the player", async () => {
    let closed = false;
    const { container } = mount({
      clip: CLIP,
      onClose: () => {
        closed = true;
      },
    });
    playCover(container);
    tap(frameOf(container)!);
    await settled();
    expect(closed).toBe(false);
  });

  // The black around the frame is the view's own, and a tap there is the way out.
  it("closes on a tap on the black beside the frame", async () => {
    let closed = false;
    const { stage } = mount({
      clip: CLIP,
      onClose: () => {
        closed = true;
      },
    });
    tap(stage);
    await settled();
    expect(closed).toBe(true);
  });

  // A frame never answering its load event is drawn anyway. The words and the retry sit under it.
  it("says the frame is late, and asks a new one on the retry", () => {
    vi.useFakeTimers();
    const { container } = mount({ clip: CLIP });
    playCover(container);
    vi.advanceTimersByTime(8_000);
    const bar = [...container.querySelectorAll('[role="status"]')].find((one) =>
      one.textContent?.includes("重试"),
    );
    expect(bar, "the bar over the frame").toBeTruthy();
    const first = frameOf(container);
    bar!.querySelector("button")!.click();
    expect(frameOf(container), "a frame that asks again").not.toBe(first);
    vi.useRealTimers();
  });
});

describe("the square whose picture will not come", () => {
  // Each of these asks the read the squares share, so each starts from a fresh answer.
  beforeEach(() => {
    createXGallery().arrived(RESIZED);
    createXGallery().arrived(X);
  });

  // The viewer asks about the address on the screen, so a picture stopped by the browser's filter
  // list is marked here, with the way out the card offers. The link is drawn only for that reason, so
  // its presence is the answer.
  it("offers the picture the browser refused", () => {
    createXGallery().refused(X);
    const { container } = mount({ imageUrl: X });
    expect(container.textContent).toContain(tr("picture.xRefused"));
    const link = container.querySelector("a")!;
    expect(link.getAttribute("href")).toBe(WHOLE);
    expect(link.getAttribute("aria-label")).toBe(tr("detail.openPicture"));
  });

  // The link is a request to another site, which is a different thing from leaving the view.
  it("leaves the view open under a tap on the link", async () => {
    let closed = false;
    createXGallery().refused(X);
    const { container } = mount({
      imageUrl: X,
      onClose: () => {
        closed = true;
      },
    });
    tap(container.querySelector("a")!);
    await settled();
    expect(closed).toBe(false);
  });

  // With no link to offer there is nothing on the screen left to ask for, so a tap is the way out and
  // the double tap has no picture to stand up.
  it("closes on a tap when the mark has no link", () => {
    vi.useFakeTimers();
    let closed = false;
    const { container, stage } = mount({
      imageUrl: X,
      onClose: () => {
        closed = true;
      },
    });
    vi.advanceTimersByTime(X_STALL_MS);
    expect(container.textContent).toContain(tr("picture.xBlocked"));
    expect(container.querySelector("a"), "no link to offer").toBeNull();
    tap(stage);
    vi.advanceTimersByTime(DOUBLE_TAP_MS + 10);
    expect(closed).toBe(true);
    vi.useRealTimers();
  });
});

describe("swiping through the zoom", () => {
  /** happy-dom has no `PointerEvent`, so the kind and the finger go on a mouse event. */
  const finger = (el: EventTarget, type: string, x: number, id = 1): void => {
    const event = new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: 40,
    });
    Object.assign(event, { pointerType: "touch", pointerId: id });
    el.dispatchEvent(event);
  };

  it("lets Panzoom keep the press at the fitted scale", () => {
    const { stage } = mount();
    finger(stage, "pointerdown", 200);
    finger(stage, "pointerdown", 210, 2);
    expect(downs.length).toBe(2);
  });

  it("keeps the old picture out of the incoming square's loading", () => {
    ready.add(RESIZED);
    const urls = [RESIZED, "second.jpg"];
    const { container } = mount({
      count: 2,
      index: () => 0,
      urlAt: (i) => urls[i],
    });
    Object.defineProperty(container, "clientWidth", {
      value: 400,
      configurable: true,
    });
    finger(container, "pointerdown", 200);
    finger(container, "pointermove", 80);
    const riding = zoomAside(container, urls[1]);
    expect(
      riding.querySelector(".bg-black"),
      "the wait has its own black",
    ).not.toBeNull();
  });

  it("carries the picture and brings the next square in", () => {
    reduceMotion();
    const urls = ["one.jpg", "two.jpg", "three.jpg"];
    let at = 1;
    const steps: number[] = [];
    const { container } = mount({
      count: 3,
      index: () => at,
      onStep: (delta) => {
        steps.push(delta);
        at += delta;
      },
      urlAt: (i) => urls[i],
      fullAt: (i) => `full-${i}.jpg`,
    });
    Object.defineProperty(container, "clientWidth", {
      value: 400,
      configurable: true,
    });

    finger(container, "pointerdown", 200);
    finger(container, "pointermove", 80);
    expect(zoomTrack(container).style.transform).toBe("translateX(-120px)");
    const riding = zoomAside(container, urls[2]);
    expect(riding.querySelector("img")?.getAttribute("src")).toBe(urls[2]);
    expect(riding.style.transform).toBe(`translateX(${sideOf(1, 8)})`);

    finger(container, "pointerup", 80);
    expect(steps).toEqual([1]);
    expect(at).toBe(2);
  });

  it("keeps one Panzoom binding through picture turns", async () => {
    reduceMotion();
    const [index, setIndex] = createSignal(0);
    const { container } = mount({
      count: 3,
      index,
      onStep: () => setIndex(1),
      urlAt: (i) => `${i}.jpg`,
    });
    Object.defineProperty(container, "clientWidth", {
      value: 400,
      configurable: true,
    });
    const target =
      zoomTrack(container).querySelector<HTMLElement>(".relative")!;
    expect(bound.length).toBe(1);
    finger(target, "pointerdown", 200);
    finger(target, "pointermove", 80);
    finger(target, "pointerup", 80);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(untrack(index)).toBe(1);
    expect(bound.length).toBe(1);
  });

  it("does not start the player when a drag starts on the cover", () => {
    reduceMotion();
    const { container } = mount({ count: 3, index: () => 1, clip: CLIP });
    Object.defineProperty(container, "clientWidth", {
      value: 400,
      configurable: true,
    });
    const cover = container.querySelector<HTMLButtonElement>(
      `button[aria-label="${tr("detail.playDebut")}"]`,
    )!;
    finger(cover, "pointerdown", 200);
    finger(cover, "pointermove", 80);
    cover.click();
    expect(container.querySelector("iframe")).toBeNull();
  });

  it("still starts the player for a tap on the cover", () => {
    const { container } = mount({ clip: CLIP });
    const cover = container.querySelector<HTMLButtonElement>(
      `button[aria-label="${tr("detail.playDebut")}"]`,
    )!;
    finger(cover, "pointerdown", 200);
    finger(cover, "pointerup", 200);
    cover.click();
    expect(container.querySelector("iframe")!.src).toContain(
      "bvid=BV1GJ411x7h7",
    );
  });

  it("turns the page from the clip cover under a finger", () => {
    reduceMotion();
    const steps: number[] = [];
    const { container } = mount({
      count: 3,
      index: () => 1,
      clip: CLIP,
      onStep: (delta) => steps.push(delta),
      urlAt: (i) => `${i}.jpg`,
      clipAt: (i) => (i === 1 ? CLIP : undefined),
    });
    Object.defineProperty(container, "clientWidth", {
      value: 400,
      configurable: true,
    });
    const cover = container.querySelector<HTMLButtonElement>(
      `button[aria-label="${tr("detail.playDebut")}"]`,
    )!;
    finger(cover, "pointerdown", 200);
    finger(cover, "pointermove", 80);
    finger(cover, "pointerup", 80);
    expect(steps).toEqual([1]);
  });

  it("turns the page from the player's swipe band", () => {
    reduceMotion();
    const steps: number[] = [];
    const { container } = mount({
      count: 3,
      index: () => 1,
      clip: CLIP,
      onStep: (delta) => steps.push(delta),
      urlAt: (i) => `${i}.jpg`,
      clipAt: (i) => (i === 1 ? CLIP : undefined),
    });
    Object.defineProperty(container, "clientWidth", {
      value: 400,
      configurable: true,
    });
    container
      .querySelector<HTMLButtonElement>(
        `button[aria-label="${tr("detail.playDebut")}"]`,
      )!
      .click();
    container.querySelector("iframe")!.dispatchEvent(new Event("load"));
    const band = container.querySelector<HTMLElement>(".pic-swipe")!;
    expect(band).toBeTruthy();
    finger(band, "pointerdown", 200);
    finger(band, "pointermove", 80);
    finger(band, "pointerup", 80);
    expect(steps).toEqual([1]);
  });

  it("slides the moving layer and leaves the overlay in place", () => {
    const animated: HTMLElement[] = [];
    const original = Element.prototype.animate;
    Element.prototype.animate = function () {
      animated.push(this as HTMLElement);
      return {
        finished: Promise.resolve(),
        cancel: () => {},
      } as unknown as Animation;
    };
    try {
      const steps: number[] = [];
      const { container } = mount({
        count: 3,
        index: () => 1,
        onStep: (delta) => steps.push(delta),
        urlAt: (i) => `${i}.jpg`,
      });
      Object.defineProperty(container, "clientWidth", {
        value: 400,
        configurable: true,
      });
      finger(container, "pointerdown", 200);
      finger(container, "pointermove", 80);
      finger(container, "pointerup", 80);
      expect(animated[0]).toBe(zoomTrack(container));
      expect(animated[0].classList.contains("zoom-box")).toBe(false);
    } finally {
      Element.prototype.animate = original;
    }
  });

  it("leaves a zoomed picture to Panzoom", async () => {
    reduceMotion();
    const steps: number[] = [];
    const { container } = mount({
      count: 3,
      index: () => 1,
      onStep: (delta) => steps.push(delta),
      urlAt: (i) => `${i}.jpg`,
    });
    Object.defineProperty(container, "clientWidth", {
      value: 400,
      configurable: true,
    });
    wheel(container);
    await frame();

    finger(container, "pointerdown", 200);
    finger(container, "pointermove", 80);
    finger(container, "pointerup", 80);
    expect(steps).toEqual([]);
  });
});

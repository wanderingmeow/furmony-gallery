import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSignal } from "solid-js";
import { createXGallery, X_STALL_MS } from "../../stores/xReachStore";
import { tr } from "../../i18n";
import type { Held } from "./galleryTestKit";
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

import { createGalleryTestKit } from "./galleryTestKit";

const kit = createGalleryTestKit({ imageReady, preloadImage });
const {
  URLS,
  X,
  SCREEN_H,
  job,
  asked,
  queue,
  neverSettles,
  mount,
  mainPic,
  onLayer,
  skeletonBlock,
} = kit;

afterEach(kit.reset);

describe("The flow between pictures", () => {
  // The index is per gallery: a swipe in one test must not start the next one part way through.
  const open = (start = 0) => {
    const [index, setIndex] = createSignal(start);
    return {
      ...mount({ maxH: SCREEN_H, holdHeight: true, index, setIndex }),
      turn: setIndex,
    };
  };
  // The two layers are the only pictures drawn inside each other; thumbnails crop instead.
  const layers = (host: HTMLElement) => [
    ...host.querySelectorAll<HTMLImageElement>("img.object-contain"),
  ];
  const top = (host: HTMLElement) => layers(host)[1];
  const fadeIn = async (host: HTMLElement, job: Held): Promise<void> => {
    job.settle();
    await Promise.resolve();
    expect(onLayer(top(host)).style.opacity).toBe("0");
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => resolve()),
    );
    expect(onLayer(top(host)).style.opacity).toBe("0");
    await vi.waitFor(() => expect(onLayer(top(host)).style.opacity).toBe("1"));
  };

  it("keeps the picture on screen while the next one is fetched", () => {
    imageReady.mockReturnValue(true);
    const jobs = queue();
    const { host, done, turn } = open();
    turn(1);
    expect(mainPic(host)!.src).toBe(URLS[0]);
    expect(top(host).src).toBe(URLS[1]);
    expect(onLayer(top(host)).style.opacity).toBe("0");
    expect(host.querySelector(".spinner")).not.toBeNull();
    expect(jobs.get(URLS[1])).toBeDefined();
    done();
  });

  it("fades the next picture in, then puts it on screen", async () => {
    imageReady.mockReturnValue(true);
    const jobs = queue();
    const { host, done, turn } = open();
    turn(1);
    await fadeIn(host, jobs.get(URLS[1])!);
    await vi.waitFor(() => expect(layers(host).length).toBe(1));
    expect(mainPic(host)!.src).toBe(URLS[1]);
    done();
  });

  it("keeps the fade when the picture is already ready", async () => {
    imageReady.mockReturnValue(true);
    preloadImage.mockImplementation(() => job());
    const { host, done } = open();
    host.querySelector<HTMLButtonElement>('[data-thumb="1"]')!.click();
    await Promise.resolve();
    expect(onLayer(top(host)).style.opacity).toBe("0");
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => resolve()),
    );
    expect(onLayer(top(host)).style.opacity).toBe("0");
    await vi.waitFor(() => expect(onLayer(top(host)).style.opacity).toBe("1"));
    done();
  });

  // A picture loaded before is already in the job cache. A strip pick still has to mount the
  // overlay clear and then fade it in, not jump straight to the new picture.
  it("fades a picture that was loaded before", async () => {
    imageReady.mockReturnValue(false);
    const jobs = queue();
    const { host, done, turn } = open();
    jobs.get(URLS[0])!.settle();
    await vi.waitFor(() => expect(mainPic(host)).not.toBeNull());
    turn(1);
    jobs.get(URLS[1])!.settle();
    await vi.waitFor(() => expect(mainPic(host)!.src).toBe(URLS[1]));
    await vi.waitFor(() => expect(layers(host).length).toBe(1));
    turn(0);
    await vi.waitFor(() => expect(mainPic(host)!.src).toBe(URLS[0]));
    await vi.waitFor(() => expect(layers(host).length).toBe(1));
    turn(1);
    await Promise.resolve();
    expect(top(host).src, "the incoming picture is the top layer").toBe(
      URLS[1],
    );
    expect(onLayer(top(host)).style.opacity, "the overlay starts clear").toBe(
      "0",
    );
    await vi.waitFor(() => expect(onLayer(top(host)).style.opacity).toBe("1"));
    await vi.waitFor(() => expect(layers(host).length).toBe(1));
    expect(mainPic(host)!.src, "the picture is on screen after the fade").toBe(
      URLS[1],
    );
    done();
  });

  it("crossfades after a tap on the card", async () => {
    imageReady.mockReturnValue(true);
    const jobs = queue();
    let opened = 0;
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({
      index,
      setIndex,
      maxH: SCREEN_H,
      holdHeight: true,
      onOpenFull: () => (opened += 1),
    });
    const press = (type: string): void => {
      const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: 200,
        clientY: 200,
      });
      Object.assign(event, { pointerType: "touch", pointerId: 1 });
      host.querySelector<HTMLElement>(".pic-card")!.dispatchEvent(event);
    };
    press("pointerdown");
    press("pointerup");
    mainPic(host)!.click();
    expect(opened).toBe(1);
    host.querySelector<HTMLButtonElement>('[data-thumb="1"]')!.click();
    expect(top(host).src).toBe(URLS[1]);
    await fadeIn(host, jobs.get(URLS[1])!);
    done();
  });

  it("crossfades when a strip thumbnail is picked", async () => {
    imageReady.mockReturnValue(true);
    const jobs = queue();
    const { host, done } = open();
    host.querySelector<HTMLButtonElement>('[data-thumb="1"]')!.click();
    expect(top(host).src).toBe(URLS[1]);
    await fadeIn(host, jobs.get(URLS[1])!);
    done();
  });

  it("ends the fade when a finger takes the card", async () => {
    imageReady.mockReturnValue(true);
    const jobs = queue();
    const { host, done } = open();
    host.querySelector<HTMLButtonElement>('[data-thumb="1"]')!.click();
    jobs.get(URLS[1])!.settle();
    await vi.waitFor(() => expect(onLayer(top(host)).style.opacity).toBe("1"));
    const press = (type: string): void => {
      const event = new MouseEvent(type, {
        bubbles: true,
        clientX: 200,
        clientY: 200,
      });
      Object.defineProperty(event, "pointerType", { value: "touch" });
      Object.defineProperty(event, "pointerId", { value: 1 });
      host.querySelector<HTMLElement>(".pic-card")!.dispatchEvent(event);
    };
    press("pointerdown");
    await Promise.resolve();
    expect(layers(host), "no layer fades on a card in hand").toHaveLength(1);
    expect(mainPic(host)!.src).toBe(URLS[1]);
    press("pointerup");
    done();
  });

  it("crossfades when the cursor turns the page", async () => {
    imageReady.mockReturnValue(true);
    const jobs = queue();
    const { host, done } = open();
    host.querySelector<HTMLElement>(".pic-edge-next.turns")!.click();
    expect(top(host).src).toBe(URLS[1]);
    await fadeIn(host, jobs.get(URLS[1])!);
    done();
  });

  it("keeps the old fetch but does not show it after returning", async () => {
    imageReady.mockReturnValue(true);
    const jobs = queue();
    const { host, done, turn } = open();
    turn(1);
    turn(0);
    expect(
      asked.some(
        (one) => one.src === URLS[1] && one.job.cancel.mock.calls.length > 0,
      ),
      "the old fetch still answers a later turn",
    ).toBe(false);
    jobs.get(URLS[1])!.settle();
    await Promise.resolve();
    expect(mainPic(host)!.src).toBe(URLS[0]);
    expect(layers(host), "the abandoned picture stays hidden").toHaveLength(1);
    done();
  });

  it("cuts the fade short on a swipe back to the picture underneath", async () => {
    imageReady.mockReturnValue(true);
    const jobs = queue();
    const { host, done, turn } = open();
    turn(1);
    jobs.get(URLS[1])!.settle();
    await vi.waitFor(() => expect(onLayer(top(host)).style.opacity).toBe("1"));
    turn(0);
    await vi.waitFor(() => expect(layers(host).length).toBe(1));
    expect(mainPic(host)!.src).toBe(URLS[0]);
    done();
  });

  it("stops a download still running when the gallery goes away", () => {
    imageReady.mockReturnValue(true);
    const jobs = queue();
    const { done, turn } = open();
    turn(1);
    done();
    expect(jobs.get(URLS[1])!.cancel).toHaveBeenCalled();
  });

  it("holds the skeleton until the first picture settles", async () => {
    imageReady.mockReturnValue(false);
    const jobs = queue();
    const { host, done } = open();
    expect(skeletonBlock(host)).not.toBeNull();
    jobs.get(URLS[0])!.settle();
    await vi.waitFor(() => expect(skeletonBlock(host)).toBeNull());
    expect(mainPic(host)!.src).toBe(URLS[0]);
    done();
  });
});

describe("a picture from X that will not arrive", () => {
  // Any arrival clears the visit's memory of X, which each case here starts fresh.
  beforeEach(() => {
    createXGallery().arrived(X);
  });

  it("settles the first square on the mark when its request is never answered", () => {
    vi.useFakeTimers();
    imageReady.mockReturnValue(false);
    const { host, done } = mount({ images: [X] });
    expect(skeletonBlock(host), "the skeleton").not.toBeNull();
    vi.advanceTimersByTime(X_STALL_MS);
    expect(skeletonBlock(host), "the skeleton is gone").toBeNull();
    expect(host.textContent).toContain(tr("picture.xBlocked"));
    done();
    vi.useRealTimers();
  });

  it("marks over the good picture still on screen when the new square's host is given up on", () => {
    imageReady.mockImplementation((src: string) => src !== X);
    preloadImage.mockImplementation(neverSettles);
    const [index, setIndex] = createSignal(0);
    createXGallery().refused(X);
    const { host, done } = mount({
      index,
      setIndex,
      images: ["https://bucket.test/one.png", X],
    });
    setIndex(1);
    const dim = onLayer(host.querySelector(".spinner")!);
    expect(dim.style.opacity, "no dim").toBe("0");
    expect(host.textContent, "the reason").toContain(tr("picture.xRefused"));
    done();
  });

  // The layer is found through its words, which are the visible text drawn inside it.
  it("fades the mark in", () => {
    vi.useFakeTimers();
    imageReady.mockReturnValue(true);
    const { host, done } = mount({ images: [X] });
    const layer = host
      .querySelector(`span.block`)!
      .closest(`.absolute`) as HTMLElement;
    expect(layer.style.opacity, "down").toBe("0");
    vi.advanceTimersByTime(X_STALL_MS);
    expect(layer.style.opacity, "up").toBe("1");
    expect(host.textContent).toContain(tr("picture.xBlocked"));
    done();
    vi.useRealTimers();
  });

  // A mark ends the switch it covers, so the box holds the square the user asked for. The next
  // switch fades from the marked square: a box that still held an older picture would crossfade it
  // back up from under the mark.
  it("does not carry the picture from before the mark into the next switch", () => {
    imageReady.mockReturnValue(true);
    preloadImage.mockImplementation(neverSettles);
    const [index, setIndex] = createSignal(0);
    createXGallery().refused(X);
    const { host, done } = mount({
      index,
      setIndex,
      images: ["https://bucket.test/c.png", X, "https://bucket.test/d.png"],
    });
    setIndex(1);
    expect(mainPic(host)!.src, "the box holds the marked square").toBe(X);
    setIndex(2);
    expect(mainPic(host)!.src, "the fade starts from the marked square").toBe(
      X,
    );
    done();
  });

  // The same swipe with nothing known about X: the dim is what the user sees while a picture the
  // sheet has no read on is on its way.
  it("still dims for a host the sheet has not given up on", () => {
    imageReady.mockImplementation((src: string) => src !== X);
    preloadImage.mockImplementation(neverSettles);
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({
      index,
      setIndex,
      images: ["https://bucket.test/one.png", X],
    });
    setIndex(1);
    const dim = onLayer(host.querySelector(".spinner")!);
    expect(dim.style.opacity, "the dim").toBe("1");
    done();
  });

  const failedPicture = () => {
    imageReady.mockReturnValue(true);
    const out = mount({ images: [X] });
    out.host.querySelector("img")!.dispatchEvent(new Event("error"));
    return out;
  };

  it("writes the reason on a link out of the failed picture", () => {
    const { host, done } = failedPicture();
    const lines = [...host.querySelectorAll("a span.block")].map(
      (one) => one.textContent,
    );
    expect(lines).toEqual([
      tr("picture.xRefused"),
      tr("picture.xRefusedNote"),
      tr("picture.xRefusedFix"),
    ]);
    const link = host.querySelector("a")!;
    expect(link.getAttribute("href")).toBe(X);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("aria-label")).toBe(tr("detail.openPicture"));
    done();
  });

  it("says nothing about X on a picture from another host", () => {
    imageReady.mockReturnValue(true);
    const { host, done } = mount({ images: ["https://bucket.test/one.png"] });
    host.querySelector("img")!.dispatchEvent(new Event("error"));
    expect(host.querySelector("a"), "no link").toBeNull();
    done();
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { createSignal } from "solid-js";
import { createXGallery } from "../../stores/xReachStore";
import { tr } from "../../i18n";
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
const { X, CLIP, neverSettles, mount, mainPic } = kit;

afterEach(kit.reset);

// A pointer turns the page from the outer quarter of the box. Touch keeps the whole box for the tap
// that opens the viewer, so these bands answer a mouse and nothing else.
describe("the edge of the box under a pointer", () => {
  // The band that owns that side: its cursor and its click.
  const band = (host: HTMLElement, side: "prev" | "next"): HTMLElement | null =>
    host.querySelector(`.pic-edge-${side}.turns`);
  // The clip's own square. Tapping it puts a player in the box.
  const clipSquare = (host: HTMLElement): HTMLButtonElement | null =>
    host.querySelector<HTMLButtonElement>("[data-clip]");
  const cover = (host: HTMLElement): HTMLButtonElement | null =>
    host.querySelector<HTMLButtonElement>(
      `button[aria-label="${tr("detail.playDebut")}"]`,
    );
  const frame = (host: HTMLElement): HTMLIFrameElement | null =>
    host.querySelector("iframe");
  // The strip runs picture, clip, picture, picture, and the clip is the square on screen.
  const withPlayer = () => {
    const [index, setIndex] = createSignal(0);
    return {
      ...mount({ index, setIndex, video: () => CLIP, videoAfter: () => 1 }),
      seen: index,
    };
  };

  const open = (start: number) => {
    const [index, setIndex] = createSignal(start);
    return { ...mount({ index, setIndex }), seen: index };
  };

  it("turns only where a page stands", () => {
    imageReady.mockReturnValue(true);
    const back = open(1);
    band(back.host, "prev")!.click();
    expect(back.seen()).toBe(0);
    back.done();

    const forward = open(0);
    band(forward.host, "next")!.click();
    expect(forward.seen()).toBe(1);
    forward.done();

    const first = open(0);
    expect(
      band(first.host, "prev"),
      "the first square has no page before",
    ).toBe(null);
    expect(band(first.host, "next")).not.toBeNull();
    first.done();

    const last = open(1);
    expect(band(last.host, "next"), "the last square has no page after").toBe(
      null,
    );
    expect(band(last.host, "prev")).not.toBeNull();
    last.done();
  });

  // A video does not take the outer quarters. The reader who turned to it can turn past it without
  // touching the player, and a band under the frame would answer nothing.
  it("turns the page from the edge while the player holds the box", () => {
    imageReady.mockReturnValue(true);
    const { host, done, seen } = withPlayer();
    clipSquare(host)!.click();
    cover(host)!.click();
    expect(band(host, "prev")).not.toBeNull();
    expect(band(host, "next")).not.toBeNull();
    band(host, "next")!.click();
    expect(seen()).toBe(2);
    expect(frame(host), "the clip stops with the page").toBeNull();
    done();
  });

  // The band is painted over the frame, which is what makes the click above reach it.
  it("stands over the player and the picture on its way in", async () => {
    imageReady.mockReturnValue(true);
    const { host, done } = withPlayer();
    clipSquare(host)!.click();
    cover(host)!.click();
    const layer = frame(host)!.parentElement!;
    const box = layer.parentElement!;
    const place = (one: Element): number => [...box.children].indexOf(one);
    expect(place(band(host, "next")!)).toBeGreaterThan(place(layer));
    done();

    const [index, setIndex] = createSignal(0);
    const next = mount({ index, setIndex });
    setIndex(1);
    const pictureBox = mainPic(next.host)!.parentElement!;
    const onLayer = (): number =>
      [...pictureBox.children].findIndex(
        (one) => one.querySelector(`img[src*="two.png"]`) !== null,
      );
    const bandAt = [...pictureBox.children].findIndex(
      (one) =>
        one instanceof HTMLElement && one.classList.contains("pic-edge-prev"),
    );
    await vi.waitFor(() =>
      expect(onLayer(), "the incoming picture is on a layer").toBeGreaterThan(
        -1,
      ),
    );
    expect(bandAt, "the band stands over it").toBeGreaterThan(onLayer());
    next.done();
  });

  // The player answers its own taps, so the box stops offering a zoom over the frame. The outer
  // quarters keep their chevrons, which the bands set on themselves.
  it("stops offering a zoom while the player holds the box", () => {
    imageReady.mockReturnValue(true);
    const { host, done } = withPlayer();
    const offersZoom = () =>
      host.querySelector(".pic-box")!.classList.contains("clip-up");
    expect(offersZoom(), "the cover is up").toBe(false);
    clipSquare(host)!.click();
    cover(host)!.click();
    expect(offersZoom(), "the cover still holds").toBe(false);
    frame(host)!.dispatchEvent(new Event("load"));
    expect(offersZoom(), "the frame is drawn").toBe(true);
    clipSquare(host)!.click();
    expect(offersZoom(), "the player is gone").toBe(false);
    done();
  });

  // A picture that did not arrive gives the box to the way out of the mark, so an edge that turned
  // the page would take the one click the user needs.
  it("keeps a picture that did not arrive for its way out", () => {
    imageReady.mockImplementation((src: string) => src !== X);
    preloadImage.mockImplementation(neverSettles);
    const [index, setIndex] = createSignal(0);
    createXGallery().refused(X);
    const { host, done } = mount({
      index,
      setIndex,
      images: ["https://bucket.test/one.png", X],
    });
    expect(band(host, "next"), "the good square has a band").not.toBeNull();
    setIndex(1);
    expect(host.textContent).toContain(tr("picture.xRefused"));
    expect(band(host, "prev")).toBeNull();
    expect(band(host, "next")).toBeNull();
    done();
  });

  // A browser holds the cursor of the element under the pointer until the pointer moves, so the band
  // stays in the box and loses its cursor there.
  it("keeps the band in the box when that side has nowhere to turn", () => {
    imageReady.mockReturnValue(true);
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({ index, setIndex });
    expect(band(host, "next")).not.toBeNull();
    setIndex(1);
    expect(
      host.querySelector(".pic-edge-next"),
      "the band stays",
    ).not.toBeNull();
    expect(band(host, "next"), "and it no longer turns").toBeNull();
    done();
  });
});

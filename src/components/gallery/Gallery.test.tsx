import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "solid-js/web";
import { createSignal } from "solid-js";
import { Gallery } from "./Gallery";
import { gallerySlots } from "./slots";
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
  SCREEN_H,
  stubObserver,
  widenWatcher,
  widen,
  withSource,
  mount,
  mainPic,
  skeletonBlock,
} = kit;

afterEach(kit.reset);

describe("Gallery first picture", () => {
  it("opens on the picture the browser already holds", () => {
    imageReady.mockReturnValue(true);
    const { host, done } = mount();
    expect(imageReady).toHaveBeenCalledTimes(1);
    expect(imageReady).toHaveBeenCalledWith(URLS[0]);
    expect(skeletonBlock(host)).toBeNull();
    const pic = mainPic(host);
    expect(pic).not.toBeNull();
    expect(pic!.style.opacity).toBe("1");
    // The layout gives this picture its height, so nothing has to grow into place.
    expect(pic!.style.height).toBe("auto");
    done();
  });

  it("holds the space with a skeleton while the first picture is downloaded", async () => {
    const { host, done } = mount();
    expect(skeletonBlock(host)).not.toBeNull();
    await vi.waitFor(() => expect(mainPic(host)).not.toBeNull());
    expect(skeletonBlock(host)).toBeNull();
    done();
  });
});

describe("A panel that holds its height", () => {
  const held = () => mount({ maxH: SCREEN_H, holdHeight: true });

  it("stands at the height the screen gives, whatever the picture's shape", () => {
    imageReady.mockReturnValue(true);
    const { host, done } = held();
    const pic = mainPic(host)!;
    // A 1000x500 source in a 300px column fits 150 tall. The box stands at the room the screen
    // gives at that width.
    Object.defineProperty(pic.parentElement!, "clientWidth", {
      value: 300,
      configurable: true,
    });
    Object.defineProperty(pic, "naturalWidth", {
      value: 1000,
      configurable: true,
    });
    Object.defineProperty(pic, "naturalHeight", {
      value: 500,
      configurable: true,
    });
    expect(pic.style.height).toBe(`${SCREEN_H}px`);
    done();
  });

  it("animates the fade and nothing else", () => {
    imageReady.mockReturnValue(true);
    const { host, done } = held();
    const move = mainPic(host)!.style.transition;
    expect(move).toContain("opacity");
    expect(move).not.toContain("height");
    done();
  });

  it("keeps that height while the next picture arrives", async () => {
    imageReady.mockReturnValue(true);
    const [index, setIndex] = createSignal(1);
    const { host, done } = mount({
      maxH: SCREEN_H,
      holdHeight: true,
      index,
      setIndex,
    });
    const pic = mainPic(host)!;
    expect(pic.style.height).toBe(`${SCREEN_H}px`);
    setIndex(1);
    await vi.waitFor(() => expect(pic.src).toBe(URLS[1]));
    expect(pic.style.height).toBe(`${SCREEN_H}px`);
    done();
  });

  it("reports nothing to the card around it at mount", () => {
    imageReady.mockReturnValue(true);
    const changes = vi.fn();
    const host = document.createElement("div");
    document.body.appendChild(host);
    const dispose = render(
      () => (
        <Gallery
          slots={gallerySlots(URLS, [])}
          index={() => 0}
          setIndex={() => {}}
          onOpenFull={() => {}}
          maxH={SCREEN_H}
          holdHeight
          onPicHeightChange={changes}
        />
      ),
      host,
    );
    expect(changes).not.toHaveBeenCalled();
    dispose();
    host.remove();
  });
});

describe("A container that changes width", () => {
  // The observers, the widths and the shapes are answered through the helpers at the top.

  it("redoes the height when the container gets wider", async () => {
    imageReady.mockReturnValue(true);
    stubObserver();
    const { host, done } = mount();
    const pic = mainPic(host)!;
    widen(pic.parentElement!, 300);
    withSource(pic, 1000, 500);
    pic.style.height = "242px"; // the height that a sideways screen left behind
    widenWatcher(pic)();
    // The width observer is answered one frame later on purpose.
    await vi.waitFor(() => expect(pic.style.height).toBe("150px"));
    done();
  });

  it("reaches back up when a taller window lifts the ceiling", async () => {
    imageReady.mockReturnValue(true);
    stubObserver();
    let raise: (px: number) => void = () => {};
    const host = document.createElement("div");
    document.body.appendChild(host);
    const dispose = render(() => {
      const [maxH, setMaxH] = createSignal(150);
      raise = setMaxH;
      return (
        <Gallery
          slots={gallerySlots(URLS, [])}
          index={() => 0}
          setIndex={() => {}}
          onOpenFull={() => {}}
          maxH={maxH()}
        />
      );
    }, host);
    const pic = mainPic(host)!;
    widen(pic.parentElement!, 1000);
    withSource(pic, 1000, 500);
    widenWatcher(pic)();
    // A source of 1000x500 stands 500 tall at 1000 of width; the short ceiling holds it at 150.
    await vi.waitFor(() => expect(pic.style.height).toBe("150px"));
    raise(600);
    await vi.waitFor(() => expect(pic.style.height).toBe("500px"));
    dispose();
    host.remove();
  });
});

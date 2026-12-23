import { afterEach, describe, expect, it, vi } from "vitest";
import { createSignal } from "solid-js";
import type { DebutVideo } from "../../data/debuts";
import { tr } from "../../i18n";
import { PICTURE_FADE_MS } from "./galleryTiming";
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
const { URLS, CLIP, PHONE_ART, CLIP_H, TALL_ART, TALL_CLIP, mount, onLayer } =
  kit;

afterEach(kit.reset);

describe("the clip of a debut", () => {
  // The bar that says the frame has not arrived. Its retry is the only thing in it that takes a tap.
  const lateBar = (host: HTMLElement): HTMLElement | null =>
    [...host.querySelectorAll<HTMLElement>('[role="status"]')].find((one) =>
      one.textContent?.includes("重试"),
    ) ?? null;
  // The frame's attributes are what the tests read while the player waits.
  // happy-dom declines to fetch a frame's document and says so once per mount; the attributes the
  // frame carries are the thing these tests read.
  const open = (
    video?: DebutVideo,
    after?: () => number,
    clipMaxH?: number,
  ) => {
    const [index, setIndex] = createSignal(0);
    const [clip, setClip] = createSignal<DebutVideo | undefined>(video);
    return {
      ...mount({
        index,
        setIndex,
        video: () => clip(),
        videoAfter: after,
        clipMaxH,
      }),
      turn: setIndex,
      replace: setClip,
    };
  };
  // The cover the frame is faded in over. It is the box's own picture, and the frame comes over it.
  const frameCover = (host: HTMLElement): HTMLImageElement | null =>
    host.querySelector("img");
  // happy-dom lays nothing out, so the width a 9:16 frame is drawn from is given here.
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });
  // The order of the squares, read off the strip: a picture names its place, the clip names itself.
  const order = (host: HTMLElement): string[] =>
    [...host.querySelectorAll<HTMLElement>("[data-thumb], [data-clip]")].map(
      (one) =>
        one.hasAttribute("data-clip") ? "clip" : `pic ${one.dataset.thumb}`,
    );
  // The strip's own square. The box of the clip holds a play button of the same name, and it comes
  // first in the document.
  const square = (host: HTMLElement): HTMLButtonElement | null =>
    host.querySelector<HTMLButtonElement>("[data-clip]");
  const cover = (host: HTMLElement): HTMLButtonElement | null =>
    host.querySelector<HTMLButtonElement>(
      `button[aria-label="${tr("detail.playDebut")}"]`,
    );
  const player = (host: HTMLElement): HTMLIFrameElement | null =>
    host.querySelector("iframe");

  it("draws the square from the cover Bilibili drew for the clip", () => {
    imageReady.mockReturnValue(true);
    const { host, done } = open(CLIP);
    const img = square(host)!.querySelector("img")!;
    expect(img.getAttribute("src")).toContain("445b0ba5");
    done();
  });

  // The detail counts the studio's own art and the album apart, and the clip belongs between them.
  it("stands after the studio's own pictures and before the album of the debut day", () => {
    imageReady.mockReturnValue(true);
    const { host, done } = open(CLIP, () => 1);
    expect(order(host)).toEqual(["pic 0", "clip", "pic 2"]);
    done();
  });

  it("stands at the end of the strip when the listing has no album beside the clip", () => {
    imageReady.mockReturnValue(true);
    const { host, done } = open(CLIP, () => 2);
    expect(order(host)).toEqual(["pic 0", "pic 1", "clip"]);
    done();
  });

  // A debut clip is shot standing up, so the box opens to its 9:16 shape for as long as that square
  // is the one on screen: before the player is asked for, while it runs, and after.
  // 583 is written out: 328 wide at 9:16 is the contract, and asking the layout for it would restate
  // the code the test reads. The screen leaves 960 here, so the shape is the shorter rule.
  it("opens the box to the clip's 9:16 shape for as long as its square is on screen", () => {
    imageReady.mockReturnValue(true);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(
      TALL_ART,
    );
    const { host, done } = open(CLIP, undefined, TALL_CLIP);
    const box = () => host.querySelector("img")!;
    expect(box().style.height).toBe("583px");
    // The ceiling that the box stands under opens with it, or the tall frame is cut back to the
    // height a still is given.
    expect(box().style.maxHeight).toBe(`${TALL_CLIP}px`);
    cover(host)!.click();
    expect(box().style.height).toBe("583px");
    square(host)!.click();
    expect(box().style.height).toBe("583px");
    done();
  });

  // The other rule, on the hardware that meets it: a phone leaves less than the clip's shape asks,
  // and the strip has to stay under a finger.
  it("keeps the box at the room the screen leaves when the shape asks for more", () => {
    imageReady.mockReturnValue(true);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(
      PHONE_ART,
    );
    const { host, done } = open(CLIP, undefined, CLIP_H);
    cover(host)!.click();
    expect(host.querySelector("img")!.style.height).toBe(`${CLIP_H}px`);
    done();
  });

  // The frame belongs to the clip's square alone: the picture beside it keeps its own shape, or
  // every switch would resize the card.
  it("leaves a picture at its own shape beside the clip's square", () => {
    imageReady.mockReturnValue(true);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(
      PHONE_ART,
    );
    const { host, done } = open(CLIP, () => 1, CLIP_H);
    expect(host.querySelector("img")!.style.height).toBe("auto");
    done();
  });

  // The square carries the state that the strip's highlight is drawn from.
  it("says the clip is on while it runs, and says so no longer when it is off", () => {
    imageReady.mockReturnValue(true);
    const { host, done } = open(CLIP);
    expect(square(host)!.getAttribute("aria-pressed")).toBe("false");
    cover(host)!.click();
    expect(square(host)!.getAttribute("aria-pressed")).toBe("true");
    square(host)!.click();
    expect(square(host)!.getAttribute("aria-pressed")).toBe("false");
    done();
  });

  it("writes on the square how long the clip runs", () => {
    imageReady.mockReturnValue(true);
    const { host, done } = open(CLIP);
    expect(square(host)!.textContent).toContain("0:18");
    done();
  });

  // Turning a page is not an ask to play. The clip's square arrives as a cover; the player starts
  // when the reader taps the cover.
  it("waits for a tap after a turned page lands on the clip's square", () => {
    imageReady.mockReturnValue(true);
    const { host, done, turn } = open(CLIP, () => 1);
    expect(
      player(host),
      "the square the sheet opened on is a picture",
    ).toBeNull();
    turn(1);
    expect(player(host), "the clip arrived as a cover").toBeNull();
    cover(host)!.click();
    expect(player(host)!.src).toContain("bvid=BV1GJ411x7h7");
    done();
  });

  // Opening a sheet spends no video data, and neither does a new listing. The reader asks for the
  // frame with a tap.
  it("keeps the player away until the reader asks for the clip", () => {
    imageReady.mockReturnValue(true);
    const first = open(CLIP);
    expect(player(first.host)).toBeNull();
    first.done();
    const changed = open();
    changed.replace(CLIP);
    expect(player(changed.host)).toBeNull();
    changed.done();
  });

  it("selects the clip from the strip without starting the player", () => {
    imageReady.mockReturnValue(true);
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({
      index,
      setIndex,
      video: () => CLIP,
      videoAfter: () => 1,
    });
    square(host)!.click();
    expect(host.textContent, "the strip chose the clip").toContain("2 /");
    expect(player(host), "the cover still waits for its own tap").toBeNull();
    done();
  });

  // A frame can sit there and never report its document. The cover holds the square, and nothing
  // tells the reader to wait or to leave, so the clock lets the frame in and the bar says why.
  it("shows the frame and a bar with a retry once the wait is long", () => {
    vi.useFakeTimers();
    imageReady.mockReturnValue(true);
    const { host, done } = open(CLIP);
    cover(host)!.click();
    vi.advanceTimersByTime(8_000);
    expect(onLayer(player(host)!).style.opacity, "the frame is let in").toBe(
      "1",
    );
    const bar = lateBar(host);
    expect(bar, "a bar with a retry").toBeTruthy();
    expect(bar!.textContent).toContain("加载中");
    done();
  });

  // The bar sits over the player. Only the retry takes a tap, so a frame that arrives after all is
  // still watchable while the bar stands.
  it("leaves the player's own controls alone under the bar", () => {
    vi.useFakeTimers();
    imageReady.mockReturnValue(true);
    const { host, done } = open(CLIP);
    cover(host)!.click();
    vi.advanceTimersByTime(8_000);
    const bar = lateBar(host)!;
    expect(bar.style.pointerEvents, "the bar itself takes nothing").toBe(
      "none",
    );
    expect(
      bar.querySelector("button")!.style.pointerEvents,
      "the retry takes its own tap",
    ).toBe("auto");
    done();
  });

  // Writing the same address back onto the frame already in the document is not a second request.
  it("asks a new frame when the retry is pressed, and stops saying late", () => {
    vi.useFakeTimers();
    imageReady.mockReturnValue(true);
    const { host, done } = open(CLIP);
    cover(host)!.click();
    vi.advanceTimersByTime(8_000);
    const first = player(host);
    lateBar(host)!.querySelector("button")!.click();
    expect(player(host), "a frame that asks again").not.toBe(first);
    expect(lateBar(host)).toBeNull();
    done();
  });

  // A frame that arrives after the bar went up closes the bar with it.
  it("says no longer that the frame is late once its document arrives", () => {
    vi.useFakeTimers();
    imageReady.mockReturnValue(true);
    const { host, done } = open(CLIP);
    cover(host)!.click();
    vi.advanceTimersByTime(8_000);
    expect(lateBar(host)).toBeTruthy();
    player(host)!.dispatchEvent(new Event("load"));
    expect(lateBar(host), "the frame answered, so the bar is done").toBeNull();
    done();
  });

  // The cover is a picture as far as the card is concerned. Its own button takes the tap, but the
  // pointer keeps the picture's cursor and the outer quarters keep the page's chevrons.
  it("keeps the picture's cursor while the cover holds", () => {
    imageReady.mockReturnValue(true);
    const { host, done } = open(CLIP);
    const cover = host.querySelector<HTMLButtonElement>(".pic-box button");
    expect(cover, "the cover takes a tap").not.toBeNull();
    expect(
      cover!.classList.contains("cursor-pointer"),
      "the picture's cursor reaches the cover",
    ).toBe(false);
    done();
  });

  // A player takes a smaller band from the finger so its top and bottom controls stay answerable.
  // A cover has no such controls, so the whole card keeps the picture's gesture.
  it("gives the finger a smaller band only once the frame is drawn", () => {
    imageReady.mockReturnValue(true);
    const { host, done } = open(CLIP);
    const swipeBand = () => host.querySelector(".pic-swipe");
    expect(swipeBand(), "the cover keeps the whole card").toBeNull();
    cover(host)!.click();
    expect(swipeBand(), "a waiting frame has no band").toBeNull();
    player(host)!.dispatchEvent(new Event("load"));
    expect(swipeBand(), "the drawn frame takes a band").not.toBeNull();
    done();
  });

  it("shows no square when the listing has no clip", () => {
    imageReady.mockReturnValue(true);
    const { host, done } = open();
    expect(square(host)).toBeNull();
    done();
  });

  it("mounts the player over the picture when the square is tapped", () => {
    imageReady.mockReturnValue(true);
    const { host, done } = open(CLIP);
    cover(host)!.click();
    const src = player(host)!.src;
    expect(src).toContain("bvid=BV1GJ411x7h7");
    // The player reads its switches as words: `1` is not read as true, and the mobile player will
    // not start on it.
    expect(src).toContain("autoplay=true");
    expect(src).toContain("muted=true");
    expect(src).toContain("danmaku=false");
    // The part of a multi-part video is `p`. `page` is not a name the player reads.
    expect(src).toContain("p=1");
    expect(src).not.toContain("page=1");
    // The player is asked to draw the cover, so the frame arrives on a picture.
    expect(src).toContain("poster=1");
    done();
  });

  // The tap starts the download at once. What waits is the frame's arrival: a player that appears
  // the moment of the tap is a black box, and one that appears before its own poster is drawn is a
  // flash. The clip's cover is what the user looked at last, so that is what they keep looking at.
  it("keeps the clip's own cover up while the frame loads", () => {
    imageReady.mockReturnValue(true);
    const { host, done } = open(CLIP);
    cover(host)!.click();
    const frame = player(host)!;
    expect(onLayer(frame).style.opacity).toBe("0");
    // A frame still behind its cover takes no tap.
    expect(onLayer(frame).style.pointerEvents).toBe("none");
    expect(frameCover(host)!.getAttribute("src")).toContain("445b0ba5");
    done();
  });

  // A frame that never reports is let in at the ceiling.
  it("lets the frame in when it draws or when the wait runs out", () => {
    vi.useFakeTimers();
    imageReady.mockReturnValue(true);
    const drawn = open(CLIP);
    cover(drawn.host)!.click();
    const frame = player(drawn.host)!;
    const layer = onLayer(frame);
    vi.advanceTimersByTime(4_000);
    expect(layer.style.opacity, "still behind the cover").toBe("0");
    frame.dispatchEvent(new Event("load"));
    expect(layer.style.opacity).toBe("1");
    expect(layer.style.pointerEvents).toBe("auto");
    expect(durationMs(layer)).toBe(PICTURE_FADE_MS);
    drawn.done();

    const late = open(CLIP);
    cover(late.host)!.click();
    const silent = player(late.host)!;
    vi.advanceTimersByTime(7_900);
    expect(onLayer(silent).style.opacity).toBe("0");
    vi.advanceTimersByTime(200);
    expect(onLayer(silent).style.opacity).toBe("1");
    late.done();
  });

  // The clip is Bilibili's own page inside a frame of ours: the least it can do is stay in the
  // frame, and the player still needs to run its own scripts and read its own storage.
  it("holds the frame to the least it can give the player", () => {
    imageReady.mockReturnValue(true);
    const { host, done } = open(CLIP);
    cover(host)!.click();
    const frame = player(host)!;
    expect(frame.getAttribute("sandbox")).toBe(
      "allow-scripts allow-same-origin allow-popups",
    );
    // The frame has to keep the referrer: Bilibili's CDN answers 403 to a video request that
    // arrives without one, which is the clip failing after the player itself opened.
    expect(frame.getAttribute("referrerpolicy")).toBeNull();
    // Safari keeps a cross-origin frame from starting its own muted video unless the frame is
    // allowed to autoplay.
    expect(
      frame.getAttribute("allow"),
      "the frame is allowed to autoplay",
    ).toBe("autoplay");
    done();
  });

  // A tap on the band over the player does not take the player away. The strip's square is the
  // way out; the player's own controls answer play and pause.
  it("keeps the player when the band over it is tapped", () => {
    imageReady.mockReturnValue(true);
    const { host, done } = open(CLIP);
    cover(host)!.click();
    const frame = player(host)!;
    frame.dispatchEvent(new Event("load"));
    host.querySelector<HTMLElement>(".pic-swipe")!.click();
    expect(player(host), "the player stays").toBe(frame);
    done();
  });

  // The square is the way out: it lights while the clip runs, and a second tap puts it out.
  it("takes the player away when the square is tapped again", () => {
    imageReady.mockReturnValue(true);
    const { host, done } = open(CLIP);
    cover(host)!.click();
    square(host)!.click();
    expect(player(host)).toBeNull();
    done();
  });

  // The square of the picture already on screen asks for nothing new, so the index does not move.
  // A clip that stopped only on a moved index would play on over the picture the user reached for
  // and the strip holds no lit square while the clip runs, so the tap appears dead.
  it("stops the clip for the square of the picture already on screen", () => {
    imageReady.mockReturnValue(true);
    // The strip runs picture, clip, picture, and the user is on the last of them.
    const [index, setIndex] = createSignal(2);
    const { host, done } = mount({
      index,
      setIndex,
      video: () => CLIP,
      videoAfter: () => 1,
    });
    const counter = () =>
      host.querySelector("[role='status']")!.textContent!.trim();
    square(host)!.click();
    cover(host)!.click();
    expect(player(host), "the clip is playing").not.toBeNull();
    expect(counter(), "the clip's square is on screen").toContain("2 /");
    host.querySelector<HTMLElement>('[data-thumb="2"]')!.click();
    expect(player(host), "the clip stopped").toBeNull();
    expect(counter(), "back on the picture they came from").toContain("3 /");
    done();
  });

  // The cover switches like a picture: the box crossfades to it. The strip chooses the square,
  // and the cover asks for the player. A new frame arrives with nothing drawn in it, so the frame
  // stays clear until it has.
  it("crossfades the cover in and keeps the frame clear until it draws", async () => {
    imageReady.mockReturnValue(true);
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({
      index,
      setIndex,
      video: () => CLIP,
      videoAfter: () => 1,
    });
    square(host)!.click();
    cover(host)!.click();
    expect(player(host), "the cover asked for the player").not.toBeNull();
    await vi.waitFor(() =>
      expect(host.querySelector("img")!.getAttribute("src")).toContain(
        "445b0ba5",
      ),
    );
    done();
  });

  // The cover is asked for before the user reaches the square, so the switch is not a wait.
  it("asks for the cover while the square is still in the strip", () => {
    imageReady.mockReturnValue(true);
    const { done } = mount({ video: () => CLIP, videoAfter: () => 1 });
    expect(preloadImage.mock.calls.flat()).toContain(CLIP.cover);
    done();
  });

  // The cover is drawn across, so leaving the clip must not drop the box to the cover's shape: the
  // tall frame is kept until the next picture is on screen, and the box stands up once.
  it("keeps the tall frame until the picture after the clip has landed", async () => {
    imageReady.mockReturnValue(true);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(
      TALL_ART,
    );
    const [index, setIndex] = createSignal(0);
    const { host, done } = mount({
      index,
      setIndex,
      images: [URLS[0]],
      video: () => CLIP,
      videoAfter: () => 0,
      clipMaxH: TALL_CLIP,
    });
    const box = () => host.querySelector("img")!;
    expect(box().style.height, "the clip's own frame").toBe("583px");
    setIndex(1);
    expect(box().style.height, "still the tall frame mid-switch").toBe("583px");
    await vi.waitFor(() =>
      expect(host.querySelector("img")!.getAttribute("src")).toBe(URLS[0]),
    );
    // 328 wide at 1000x500 is the picture's own shape.
    expect(box().style.height, "the picture's own shape").toBe("164px");
    done();
  });

  // A swipe or a new listing says the reader stopped watching this clip, so its sound and its bytes
  // should stop with it.
  it("stops the clip when the page turns", () => {
    imageReady.mockReturnValue(true);
    const { host, done, turn } = open(CLIP);
    cover(host)!.click();
    turn(1);
    expect(player(host)).toBeNull();
    done();
  });

  it("stops the clip when the listing changes to one with a clip of its own", () => {
    imageReady.mockReturnValue(true);
    const { host, done, replace } = open(CLIP);
    cover(host)!.click();
    replace({ ...CLIP, bv: "BV1xx411c7mD" });
    expect(player(host)).toBeNull();
    done();
  });
});

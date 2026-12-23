// The flow's edges, driven without a document: a fake art box records what the machine wrote, so
// a test reads the picture the reader ends up looking at rather than a painted layer.
import { createRoot } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";

const { preloadImage } = vi.hoisted(() => ({ preloadImage: vi.fn() }));
vi.mock("../../data/image", () => ({ preloadImage }));

import { createGalleryFlow, type ArtBox } from "./galleryFlow";
import { FADE_SETTLE_MS } from "./galleryTiming";

const A = "https://bucket.test/a.png";
const B = "https://bucket.test/b.png";
const C = "https://bucket.test/c.png";

type Pic = { naturalWidth: number; naturalHeight: number };
const shape = (): Pic => ({ naturalWidth: 1000, naturalHeight: 500 });

/** The box a flow writes to. Every write is kept, because the bug is in the order of the writes. */
function fakeBox(start: string) {
  let shown = start;
  const shownTo: string[] = [];
  const box: ArtBox & {
    current: () => string;
    readyNow: boolean;
    count: number;
    ready: (src: string) => boolean;
  } = {
    shown: () => shown,
    show: (src: string) => {
      shown = src;
      shownTo.push(src);
    },
    height: () => 100,
    raise: () => {},
    heightOf: () => 50,
    fit: () => 50,
    current: () => shown,
    readyNow: true,
    count: 3,
    ready: () => true,
  };
  return { box, shownTo };
}

/** A download that answers when the test says so. */
function held() {
  let settle!: (pic: Pic) => void;
  const ready = new Promise<Pic>((done) => (settle = done));
  return {
    ready,
    cancel: vi.fn(),
    settle: (pic?: Pic) => settle(pic ?? shape()),
  };
}

// The flow hands a picture over from a promise, so a frame that waits on that promise has to let
// the microtask queue drain between ticks.
const frames = async (n = 3): Promise<void> => {
  for (let i = 0; i < n; i++) await vi.advanceTimersByTimeAsync(16);
};

afterEach(() => {
  vi.useRealTimers();
  preloadImage.mockReset();
});

describe("a switch to a picture the flow already holds", () => {
  it("fades it in even while another fade is running", async () => {
    vi.useFakeTimers();
    const owed = new Map<string, ReturnType<typeof held>>();
    preloadImage.mockImplementation((src: string) => {
      const job = held();
      owed.set(src, job);
      return job;
    });

    await createRoot(async (dispose) => {
      const { box } = fakeBox(A);
      const flow = createGalleryFlow(box);

      // B is asked for and drawn. Its layer is crossing fade in over A.
      flow.send({ type: "ask", src: B, intent: "pick" });
      owed.get(B)!.settle();
      await frames();
      expect(flow.state().type).toBe("fading");

      // The reader turns to C before B's fade runs out. B stays in the flow's memory.
      flow.send({ type: "ask", src: C, intent: "pick" });
      owed.get(C)!.settle();
      await frames();
      expect(flow.state().type, "C is the switch on screen now").toBe("fading");

      // The reader turns back to B, which the flow already holds. A picture in memory still crosses
      // fade: the reader watched a layer arrive, and a jump reads as the box giving up.
      flow.send({ type: "ask", src: B, intent: "pick" });
      await frames();

      // Whichever fade runs out, the picture on screen has to be the one asked for last.
      await vi.advanceTimersByTimeAsync(FADE_SETTLE_MS * 2);
      expect(box.shown(), "the reader's last ask was B").toBe(B);
      dispose();
    });
  });
});

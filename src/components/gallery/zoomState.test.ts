import { describe, expect, it, vi } from "vitest";
import { createRoot, createSignal } from "solid-js";
import { createZoomGesture } from "./zoomGesture";
import { createZoomLevel } from "./zoomLevel";
import { createZoomView } from "./zoomView";
import type { DebutVideo } from "../../data/debuts";

const CLIP: DebutVideo = {
  bv: "BV1GJ411x7h7",
  cover: "cover.jpg",
  seconds: 18,
};
const press = (): PointerEvent =>
  new MouseEvent("pointerdown") as unknown as PointerEvent;

describe("the zoom's gesture state", () => {
  it("keeps a tap out while the last turn is still settling", () => {
    createRoot(async (dispose) => {
      const [moving] = createSignal(false);
      const [sliding] = createSignal(true);
      const [holding] = createSignal(false);
      const down = vi.fn();
      const gesture = createZoomGesture({
        moving,
        sliding,
        holding,
        onPointerDown: down,
        onPointerMove: vi.fn(),
        onPointerUp: vi.fn(),
        cancel: vi.fn(),
      });
      expect(gesture.mode()).toBe("settling");
      expect(gesture.press(press())).toBe(false);
      expect(down).not.toHaveBeenCalled();
      dispose();
    });
  });

  it("hands a press back to Panzoom when a second finger arrives", () => {
    createRoot(async (dispose) => {
      const [moving] = createSignal(false);
      const [sliding] = createSignal(false);
      const [holding] = createSignal(true);
      const cancel = vi.fn();
      const gesture = createZoomGesture({
        moving,
        sliding,
        holding,
        onPointerDown: vi.fn(),
        onPointerMove: vi.fn(),
        onPointerUp: vi.fn(),
        cancel,
      });
      expect(gesture.press(press())).toBe(true);
      expect(cancel).toHaveBeenCalledOnce();
      dispose();
    });
  });
});

describe("the zoom's view state", () => {
  it("hands the cover to the player once its frame draws", async () => {
    createRoot(async (dispose) => {
      const [clip] = createSignal<DebutVideo | undefined>(CLIP);
      const [marked] = createSignal(false);
      const [player, setPlayer] = createSignal(false);
      const view = createZoomView({ clip, marked, player });
      expect(view.content()).toBe("clip");
      expect(view.still()).toBe(true);
      setPlayer(true);
      await Promise.resolve();
      expect(view.playerUp()).toBe(true);
      expect(view.still()).toBe(false);
      dispose();
    });
  });

  it("leaves the player when the square stops being a clip", async () => {
    createRoot(async (dispose) => {
      const [clip, setClip] = createSignal<DebutVideo | undefined>(CLIP);
      const [marked] = createSignal(false);
      const [player] = createSignal(true);
      const view = createZoomView({ clip, marked, player });
      setClip(undefined);
      await Promise.resolve();
      expect(view.content()).toBe("picture");
      expect(view.playerUp()).toBe(false);
      dispose();
    });
  });
});

describe("the zoom's level state", () => {
  it("starts zoomed when the picture does not fit", async () => {
    createRoot(async (dispose) => {
      const [fitted, setFitted] = createSignal(false);
      const level = createZoomLevel(fitted);
      expect(level.state()).toBe("zoomed");
      setFitted(true);
      await Promise.resolve();
      expect(level.fitted()).toBe(true);
      dispose();
    });
  });
});

import { createSignal } from "solid-js";
import { render } from "solid-js/web";
import { describe, expect, it } from "vitest";
import { createXGallery } from "../../stores/xReachStore";
import { GalleryStrip } from "./GalleryStrip";
import type { GallerySlot } from "./slots";

const one: GallerySlot[] = [
  { kind: "pic", url: "https://bucket.test/a.png", thumb: "a.png", pic: 0 },
];
const many: GallerySlot[] = [
  { kind: "pic", url: "https://bucket.test/a.png", thumb: "a.png", pic: 0 },
  { kind: "pic", url: "https://bucket.test/b.png", thumb: "b.png", pic: 1 },
  { kind: "pic", url: "https://bucket.test/c.png", thumb: "c.png", pic: 2 },
];

describe("the strip's edge fade", () => {
  it("recomputes the mask when the squares change", async () => {
    const [slots, setSlots] = createSignal<GallerySlot[]>(one);
    const host = document.createElement("div");
    document.body.appendChild(host);
    const dispose = render(
      () => (
        <GalleryStrip
          slots={slots()}
          index={() => 0}
          playing={() => false}
          gallery={createXGallery()}
          onShow={() => {}}
          onAsk={() => {}}
          bleed={() => 0}
        />
      ),
      host,
    );
    const strip = host.querySelector<HTMLDivElement>(".overflow-x-auto")!;
    // Simulate a row that overflows the screen.
    Object.defineProperty(strip, "scrollWidth", {
      value: 600,
      configurable: true,
    });
    Object.defineProperty(strip, "clientWidth", {
      value: 300,
      configurable: true,
    });
    setSlots(many);
    await Promise.resolve();
    expect(
      strip.style.getPropertyValue("mask-image"),
      "a scrolling row gets a mask",
    ).toContain("linear-gradient");

    // A row that fits again needs no mask.
    Object.defineProperty(strip, "scrollWidth", {
      value: 100,
      configurable: true,
    });
    setSlots(one);
    await Promise.resolve();
    expect(
      strip.style.getPropertyValue("mask-image"),
      "a row that fits needs no mask",
    ).toBe("none");

    dispose();
    host.remove();
  });
});

// The outer quarter of the screen turns the page, like the gallery's picture box. This stands in
// its own file because a tap that closes the view leaves a click blocker on the document
// for a quarter second: that is what it is for between two clicks, and a trap between two tests.
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "solid-js/web";

vi.mock("@panzoom/panzoom", () => ({
  default: () => ({
    destroy: () => {},
    getScale: () => 1,
    zoomWithWheel: () => {},
  }),
}));

const { FullScreenZoom } = await import("./FullScreenZoom");

function open(props: {
  count: number;
  at: number;
  steps: number[];
  onClose?: () => void;
}): HTMLDivElement {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const dispose = render(
    () => (
      <FullScreenZoom
        imageUrl="https://bucket.invalid/a.jpg?sign=1&imageMogr2/thumbnail/1300x%3E"
        fullUrl="https://bucket.invalid/a.jpg?sign=1"
        count={props.count}
        index={() => props.at}
        onStep={(delta) => props.steps.push(delta)}
        onClose={props.onClose ?? (() => {})}
      />
    ),
    host,
  );
  afterEach(() => {
    dispose();
    host.remove();
  });
  return host.querySelector(".zoom-box") as HTMLDivElement;
}

// The band that owns that side: its cursor and its click.
const band = (
  container: HTMLElement,
  side: "prev" | "next",
): HTMLElement | null => container.querySelector(`.pic-edge-${side}.turns`);

describe("the edge of the screen turning the page", () => {
  it("turns back one square when the left edge is clicked", () => {
    const steps: number[] = [];
    band(open({ count: 3, at: 1, steps }), "prev")!.click();
    expect(steps).toEqual([-1]);
  });

  it("turns forward one square when the right edge is clicked", () => {
    const steps: number[] = [];
    band(open({ count: 3, at: 1, steps }), "next")!.click();
    expect(steps).toEqual([1]);
  });

  it("keeps a side with no page to turn to for the picture", () => {
    const steps: number[] = [];
    const container = open({ count: 2, at: 0, steps });
    expect(band(container, "prev")).toBeNull();
    expect(band(container, "next")).not.toBeNull();
    (container.querySelector(".pic-edge-prev") as HTMLElement).click();
    expect(steps, "the inert band takes nothing").toEqual([]);
  });

  // The bands stand outside the stage on purpose: the gate that closes the view on a tap holds the
  // stage, and a tap meant to turn the page must not read as one meant to leave.
  it("keeps a tap on the edge from closing the view", () => {
    let closes = 0;
    const steps: number[] = [];
    const container = open({
      count: 3,
      at: 1,
      steps,
      onClose: () => {
        closes++;
      },
    });
    const edge = band(container, "next")!;
    for (const type of ["pointerdown", "pointerup"]) {
      edge.dispatchEvent(
        new MouseEvent(type, { bubbles: true, clientX: 40, clientY: 40 }),
      );
    }
    expect(closes, "a tap on the edge is not a tap on the picture").toBe(0);
    edge.click();
    expect(steps).toEqual([1]);
  });
});

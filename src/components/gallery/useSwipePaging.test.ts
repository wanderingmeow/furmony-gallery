import { afterEach, describe, expect, it, vi } from "vitest";
import { reduceMotion } from "../../testSetup";
import {
  createSwipePaging,
  RUBBER,
  rubber,
  turnsPage,
  TURN_TRAVEL,
} from "./useSwipePaging";

const WIDTH = 400;
const GAP = 0;
const SETTLE_WAIT = 1_000;

describe("the maths of a carried move", () => {
  it("meets a drag past the end of the list with a fraction of itself", () => {
    expect(rubber(-200)).toBeCloseTo(-200 * RUBBER);
  });

  // A quarter of the box is enough to turn, and a flick is enough without the distance.
  it("turns on a quarter of the box or on a flick", () => {
    expect(WIDTH * TURN_TRAVEL).toBe(100);
    expect(turnsPage(-101, WIDTH, 0)).toBe(true);
    expect(turnsPage(-100, WIDTH, 0)).toBe(false);
    expect(turnsPage(0, WIDTH, 0.36)).toBe(true);
    expect(turnsPage(0, WIDTH, 0.35)).toBe(false);
    expect(turnsPage(20, WIDTH, -0.5)).toBe(true);
  });
});

/** The slide owns the height until it lets go. Writing the final stand when the move is decided
 *  and again when the animation is cancelled leaves no old height under the animation to ease into. */
it("stands the box at the height the slide ends on", async () => {
  const calls: string[] = [];
  const b = build({
    heights: () => ({ from: 400, to: 200 }),
    onSettle: (h) => calls.push(`start ${h}`),
    onLand: (h) => calls.push(`end ${h}`),
  });
  b.onPointerDown(touch("pointerdown", 200));
  b.onPointerMove(touch("pointermove", 80));
  b.onPointerUp(touch("pointerup", 80));
  expect(calls).toEqual(["start 200"]);
  await b.finish();
  expect(calls).toEqual(["start 200", "end 200"]);
});

it("brings the other neighbour in when the finger changes its mind", () => {
  const b = build({ index: 1, count: 3 });
  b.onPointerDown(touch("pointerdown", 200));
  b.onPointerMove(touch("pointermove", 140));
  expect(b.aside(), "the first pull brings the next square").toBe(2);
  b.onPointerMove(touch("pointermove", 260));
  expect(b.aside(), "the reversal brings the other square").toBe(0);
  expect(b.live(), "the other square stands on that side").toContain("-100%");
  b.onPointerUp(touch("pointerup", 260));
});

it("turns back after a flick without changing the square under the finger first", () => {
  const b = build({ index: 1, count: 3 });
  b.onPointerDown(touch("pointerdown", 200));
  b.onPointerMove(touch("pointermove", 80));
  b.onPointerUp(touch("pointerup", 80));
  expect(b.turns, "the first flick turned forward").toEqual([2]);

  b.onPointerDown(touch("pointerdown", 200));
  b.onPointerMove(touch("pointermove", 260));
  expect(b.aside(), "the first neighbour is still the one on screen").toBe(2);
  expect(b.offset(), "the card answers the hand right away").toBeGreaterThan(
    -120,
  );
  b.onPointerUp(touch("pointerup", 260));
  expect(b.turns, "the reversal turns back").toEqual([2, 1]);
});

// Past the last square the other side has nothing to bring in. The finger is met with the strip's
// give, and the page keeps the neighbour it first took.
it("gives way when the other side has no square", () => {
  const b = build({ index: 2, count: 3 });
  b.onPointerDown(touch("pointerdown", 200));
  b.onPointerMove(touch("pointermove", 260));
  expect(b.aside(), "the first pull brings the previous square").toBe(1);
  b.onPointerMove(touch("pointermove", 140));
  expect(b.aside(), "there is no square on the other side").toBe(1);
  expect(b.offset(), "the strip gives way").toBeLessThan(0);
  b.onPointerUp(touch("pointerup", 140));
});

/** A press, a move and a release, written the way a browser writes them. happy-dom has no
 *  `PointerEvent`, so the kind of pointer goes on by hand. */
function touch(
  type: string,
  x?: number,
  y?: number,
  pointerType = "touch",
  pointerId = 1,
) {
  const event = new MouseEvent(type, { clientX: x, clientY: y });
  Object.assign(event, { pointerType, pointerId });
  return event as unknown as PointerEvent;
}

function build(box: {
  index?: number;
  count?: number;
  heights?: () => { from: number; to: number } | null;
  onSettle?: (h: number) => void;
  onLand?: (h: number) => void;
}) {
  let index = box.index ?? 0;
  const turns: number[] = [];
  const paging = createSwipePaging({
    width: () => WIDTH,
    gap: () => GAP,
    index: () => index,
    count: () => box.count ?? 3,
    onTurn: (at) => {
      turns.push(at);
      // The page changes with the decision, the way the detail changes it.
      index = at;
    },
    heights: box.heights,
    onSettle: box.onSettle,
    onLand: box.onLand,
  });
  // The one call the browser owns: the frames it is given, the moment it is told to end, and how
  // many times it was let go.
  const frames: { from: string; to: string }[] = [];
  let end: () => void = () => {};
  let done: Promise<void> = Promise.resolve();
  let cancelled = 0;
  const el = document.createElement("div");
  el.animate = ((steps: Keyframe[]): Animation => {
    const first = steps[0] as Record<string, string>;
    const last = steps[1] as Record<string, string>;
    frames.push({ from: first.transform, to: last.transform });
    done = new Promise<void>((resolve) => {
      end = resolve;
    });
    return {
      finished: done,
      cancel: () => {
        cancelled += 1;
      },
    } as unknown as Animation;
  }) as typeof el.animate;
  paging.watch(el);
  return {
    ...paging,
    turns,
    frames,
    cancelled: () => cancelled,
    index: () => index,
    /** Let the settle end, and give the promise a turn of the loop to be answered in. */
    finish: async (): Promise<void> => {
      end();
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the finger that turns a square", () => {
  it("carries the next square in beside the one on screen", () => {
    const one = build({ index: 0 });
    one.onPointerDown(touch("pointerdown", 300));
    one.onPointerMove(touch("pointermove", -20));
    expect(one.offset()).toBe(-320);
    expect(one.aside()).toBe(1);
    expect(one.moving()).toBe(true);
  });

  // Safari sends a `pointercancel` for a finger after releasing it. Reading that as a press taken
  // mid-drag puts the card back at the start while its slide is still running.
  it("leaves a settle alone when the cancel belongs to a finger that is gone", async () => {
    const one = build({ index: 0 });
    one.onPointerDown(touch("pointerdown", 300));
    one.onPointerMove(touch("pointermove", 140));
    one.onPointerUp(touch("pointerup", 140));
    expect(one.frames.length, "the slide was asked for").toBe(1);
    one.onPointerCancel(touch("pointercancel", 140));
    expect(one.cancelled(), "the slide keeps running").toBe(0);
    expect(one.sliding(), "the turn is still in hand").toBe(true);
    expect(one.offset(), "the card stays where it was let go").toBe(-160);
    await one.finish();
    expect(one.sliding(), "the settle reports itself").toBe(false);
    expect(one.offset()).toBe(0);
  });

  // A second finger belongs to a pinch, and the page under the first finger stays in the first
  // finger's hand until that one is let go.
  it("keeps the drag away from a second finger", () => {
    const one = build({ index: 0 });
    one.onPointerDown(touch("pointerdown", 300));
    one.onPointerMove(touch("pointermove", 100));
    one.onPointerDown(touch("pointerdown", 40, undefined, "touch", 2));
    one.onPointerMove(touch("pointermove", 300, undefined, "touch", 2));
    one.onPointerUp(touch("pointerup", 300, undefined, "touch", 2));
    expect(one.turns, "the second finger turns nothing").toEqual([]);
    expect(one.offset(), "the first finger still holds").toBe(-200);
    one.onPointerUp(touch("pointerup", 180));
    expect(one.turns, "the first finger still decides").toEqual([1]);
  });

  // One finger, two squares: the square that has fully left the box hands its place to the next, so
  // the pixel under the finger never moves and the slide runs across both squares.
  it("slides across two squares when the finger keeps going", () => {
    const one = build({ index: 0, count: 5 });
    one.onPointerDown(touch("pointerdown", 300));
    one.onPointerMove(touch("pointermove", 100));
    expect(one.turns, "half a square turns nothing").toEqual([]);
    one.onPointerMove(touch("pointermove", -200));
    expect(one.turns, "the square that left turned").toEqual([1]);
    expect(one.offset(), "the finger keeps the pixel it holds").toBe(-100);
    expect(one.aside(), "the next square is now the one riding in").toBe(2);
    one.onPointerUp(touch("pointerup", -200));
    expect(one.turns, "the release does not turn a third square").toEqual([1]);
  });

  it("gives way at the last square instead of handing one over", () => {
    const one = build({ index: 0, count: 2 });
    one.onPointerDown(touch("pointerdown", 300));
    one.onPointerMove(touch("pointermove", -600));
    expect(one.turns, "the page waits for the release").toEqual([]);
    expect(one.offset(), "the end of the strip gives way").toBe(-575);
    expect(one.aside(), "the last square is the one riding in").toBe(1);
    one.onPointerUp(touch("pointerup", -600));
    expect(one.turns, "the release stops on the last square").toEqual([1]);
  });

  // Past the last square the strip gives way. A finger that comes back finds the square on the other
  // side in the move at once, from the pixel the band left the card at.
  it("answers a reversal where the strip gave way", () => {
    const one = build({ index: 1, count: 2 });
    one.onPointerDown(touch("pointerdown", 300));
    one.onPointerMove(touch("pointermove", 100));
    expect(one.aside(), "nothing rides in past the last square").toBeNull();
    expect(one.offset()).toBe(-70);
    one.onPointerMove(touch("pointermove", 140));
    expect(one.aside(), "the square before it is in the move").toBe(0);
    expect(one.offset(), "the card keeps the pixel the band left it at").toBe(
      -56,
    );
  });

  // The card slides out from under the finger, and a `pointercancel` is not delegated, so the ending
  // of a press can reach the window while the card itself stays quiet.
  it("takes a release the card never sees", async () => {
    const one = build({ index: 0 });
    one.onPointerDown(touch("pointerdown", 300));
    one.onPointerMove(touch("pointermove", 140));
    window.dispatchEvent(touch("pointerup", 140));
    expect(one.turns, "the page turned").toEqual([1]);
    expect(one.sliding(), "the slide is running").toBe(true);
    await one.finish();
    expect(one.offset()).toBe(0);
  });

  // A finger the page took back has to hand the press over, or every finger after it is read as a
  // second finger on a drag that ended a minute ago.
  it("hands the press back when the page takes the finger off the card", async () => {
    const one = build({ index: 0 });
    one.onPointerDown(touch("pointerdown", 300, undefined, "touch", 1));
    one.onPointerMove(touch("pointermove", 200, undefined, "touch", 1));
    window.dispatchEvent(touch("pointercancel", 200, undefined, "touch", 1));
    expect(one.frames.length, "the card went back on its own").toBe(1);
    await one.finish();
    one.onPointerDown(touch("pointerdown", 300, undefined, "touch", 2));
    one.onPointerMove(touch("pointermove", 260, undefined, "touch", 2));
    expect(one.aside(), "the next square is in the move").toBe(1);
  });

  // A slide that is cancelled reports an error, and a picture rebuilt mid-slide can report nothing at
  // all. The card comes back on a clock either way.
  it("hands the card back when the slide never reports", () => {
    vi.useFakeTimers();
    const one = build({ index: 0 });
    one.onPointerDown(touch("pointerdown", 300));
    one.onPointerMove(touch("pointermove", 140));
    one.onPointerUp(touch("pointerup", 140));
    expect(one.sliding()).toBe(true);
    vi.advanceTimersByTime(SETTLE_WAIT);
    expect(one.sliding(), "the turn is no longer in hand").toBe(false);
    expect(one.offset(), "the card stands where the page says").toBe(0);
    expect(one.aside(), "no square rides along").toBeNull();
    vi.useRealTimers();
  });

  it("carries the square before it the other way", () => {
    const one = build({ index: 2 });
    one.onPointerDown(touch("pointerdown", 0));
    one.onPointerMove(touch("pointermove", 200));
    expect(one.offset()).toBe(200);
    expect(one.aside()).toBe(1);
  });

  // A release past a quarter of the box is a turn, and the page changes while the square is still on
  // its way.
  it("turns the page when the move is let go past a quarter", async () => {
    const one = build({ index: 0 });
    one.onPointerDown(touch("pointerdown", 300));
    one.onPointerMove(touch("pointermove", 160));
    one.onPointerUp(touch("pointerup"));
    expect(one.turns, "the page with the decision").toEqual([1]);
    expect(one.frames).toEqual([
      { from: "translateX(-140px)", to: "translateX(-400px)" },
    ]);
    await one.finish();
    expect(one.offset(), "the layer stands ready for the next square").toBe(0);
    expect(one.aside()).toBeNull();
    expect(one.sliding(), "the card is let go").toBe(false);
  });

  // A settle still running is taken over at the pixel it had reached, so the next move carries on
  // from where the reader sees the card.
  it("takes a settle in flight where it stands", () => {
    const one = build({ index: 0 });
    one.onPointerDown(touch("pointerdown", 300));
    one.onPointerMove(touch("pointermove", 160));
    one.onPointerUp(touch("pointerup"));
    expect(one.offset(), "the settle was asked for").toBe(-140);
    one.onPointerDown(touch("pointerdown", 200));
    expect(one.offset(), "the card is let stand where it was").toBe(-140);
    expect(one.beside()?.at, "the square it left still holds the origin").toBe(
      0,
    );
    expect(one.live(), "and the one arriving still stands a step off").toBe(
      "calc(100% + 0px)",
    );
    one.onPointerMove(touch("pointermove", 100));
    expect(one.offset(), "the move carries on from there").toBe(-240);
  });

  // Under a quarter, with no speed behind it, the square goes back where it came from.
  it("leaves the page alone when the move is brought back", () => {
    const one = build({ index: 0 });
    one.onPointerDown(touch("pointerdown", 300));
    one.onPointerMove(touch("pointermove", 260));
    one.onPointerUp(touch("pointerup"));
    expect(one.turns).toEqual([]);
    expect(one.frames).toEqual([
      { from: "translateX(-40px)", to: "translateX(0px)" },
    ]);
  });

  // The first square has nothing before it: the box carries a fraction of the finger, and no square
  // rides beside it.
  it("meets a drag past the first square with the rubber band", () => {
    const one = build({ index: 0 });
    one.onPointerDown(touch("pointerdown", 0));
    one.onPointerMove(touch("pointermove", 200));
    expect(one.aside(), "nothing to show there").toBeNull();
    expect(one.offset()).toBeCloseTo(200 * RUBBER);
    one.onPointerUp(touch("pointerup"));
    expect(one.turns).toEqual([]);
  });

  it("meets a drag past the last square with the rubber band", () => {
    const one = build({ index: 2, count: 3 });
    one.onPointerDown(touch("pointerdown", 300));
    one.onPointerMove(touch("pointermove", 100));
    expect(one.aside()).toBeNull();
    expect(one.offset()).toBeCloseTo(-200 * RUBBER);
  });

  // A finger that goes down the screen meant the page, not the squares.
  it("hands a vertical move to the page", () => {
    const one = build({ index: 0 });
    one.onPointerDown(touch("pointerdown", 200, 0));
    one.onPointerMove(touch("pointermove", 210, 300));
    expect(one.offset()).toBe(0);
    expect(one.moving()).toBe(false);
    one.onPointerUp(touch("pointerup"));
    expect(one.turns).toEqual([]);
  });

  // A cursor has the edge of the box for turning a page, and a drag means nothing to it.
  it("leaves a cursor's drag alone", () => {
    const one = build({ index: 0 });
    one.onPointerDown(touch("pointerdown", 300, 0, "mouse"));
    one.onPointerMove(touch("pointermove", -300));
    expect(one.moving()).toBe(false);
    expect(one.turns).toEqual([]);
  });

  // The press was taken by a long press or a second finger: the square goes back.
  it("brings the square back when the press is taken away", () => {
    const one = build({ index: 0 });
    one.onPointerDown(touch("pointerdown", 300));
    one.onPointerMove(touch("pointermove", 100));
    one.onPointerCancel(touch("pointercancel"));
    expect(one.moving()).toBe(false);
    expect(one.turns).toEqual([]);
    expect(one.frames).toEqual([
      { from: "translateX(-200px)", to: "translateX(0px)" },
    ]);
  });

  // A reader who asked for less motion still turns the page: the decision stands, the move does not.
  it("turns without a move when the reader asked for less motion", () => {
    reduceMotion();
    const one = build({ index: 0 });
    one.onPointerDown(touch("pointerdown", 300));
    one.onPointerMove(touch("pointermove", 160));
    one.onPointerUp(touch("pointerup"));
    expect(one.turns).toEqual([1]);
    expect(one.frames, "nothing is animated").toEqual([]);
    expect(one.sliding(), "the card is let go").toBe(false);
  });

  // A finger that arrives while a square is still on its way picks the move up where it stands: the
  // layer is at -40, the finger moves 40, and the layer follows to -80.
  // A touch takes the in-flight move as it stands, the way the system galleries do: the card keeps
  // the pixel the settle had reached, and the next move carries on from there. The state a turn
  // leaves behind has to go with it, or the next turn remembers the wrong square.
  it("takes the page in flight when a finger arrives before the settle ends", () => {
    const one = build({ index: 0 });
    one.onPointerDown(touch("pointerdown", 300));
    one.onPointerMove(touch("pointermove", 160));
    one.onPointerUp(touch("pointerup"));
    expect(one.sliding(), "the page is on its way").toBe(true);
    one.onPointerDown(touch("pointerdown", 300));
    expect(one.sliding(), "the settle was let go").toBe(false);
    expect(one.offset(), "the card keeps the pixel it had reached").toBe(-140);
    expect(one.aside(), "the square riding in is the page it landed on").toBe(
      1,
    );
    expect(one.cancelled(), "the held frame is let go").toBe(1);
    one.onPointerMove(touch("pointermove", 200));
    expect(one.offset(), "and the new move carries from there").toBe(-240);
  });

  // The flicks of a reader working through a listing come faster than the settle.
  // A flick arriving while the running slide is still moving joins that slide. It lands on the square
  // already coming in, and a page turns for each square the finger reaches.
  it("turns one page per square the finger reaches", () => {
    const one = build({ index: 0, count: 5 });
    for (const [started, ended] of [
      [300, 160],
      [300, 150],
    ]) {
      one.onPointerDown(touch("pointerdown", started));
      one.onPointerMove(touch("pointermove", ended));
      one.onPointerUp(touch("pointerup"));
    }
    expect(one.turns, "both flicks land on the square that was coming").toEqual(
      [1],
    );
    one.onPointerDown(touch("pointerdown", 300));
    one.onPointerMove(touch("pointermove", -60));
    one.onPointerUp(touch("pointerup", -60));
    expect(one.turns, "a throw past a whole square turns the next one").toEqual(
      [1, 2],
    );
    expect(one.index()).toBe(2);
    expect(one.held(), "the last one is still on its way").toBe(true);
  });
});

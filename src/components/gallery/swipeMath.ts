import { FLING_SPEED } from "../../draw/fling";

/** How far across the box a move has to go for the page to turn on distance alone. */
export const TURN_TRAVEL = 0.25;

/** Past the first and the last square, a move is met with this fraction of itself. */
export const RUBBER = 0.35;

/** How long a released square takes to reach where it was decided. */
export const SETTLE_MS = 300;

/** The offset a move leaves at the end of the list, where there is nowhere to turn to. */
export function rubber(offset: number): number {
  return offset * RUBBER;
}

/** Whether the move was a turn: far enough across the box, or flicked. */
export function turnsPage(
  offset: number,
  width: number,
  velocity: number,
): boolean {
  return (
    Math.abs(offset) > width * TURN_TRAVEL || Math.abs(velocity) > FLING_SPEED
  );
}

/** How far the riding square has come, between zero and one. */
export function progressOf(
  at: number,
  pair: { sign: 1 | -1 },
  step: number,
): number {
  const across = step - Math.abs(at + pair.sign * step);
  return Math.max(0, Math.min(1, across / step));
}

/** Where a card stands one step to one side, with the gap between cards included. */
export function sideOf(sign: 1 | -1, gap: number): string {
  return `calc(${sign > 0 ? "" : "-"}100% ${sign > 0 ? "+" : "-"} ${gap}px)`;
}

import type { Accessor, Setter } from "solid-js";

/** The two squares a move runs on: the one riding in, the one holding the origin, and its side. */
export type Carried = { at: number; from: number; sign: 1 | -1 };

export type SwipeBox = {
  width: Accessor<number>;
  gap: Accessor<number>;
  index: Accessor<number>;
  count: Accessor<number>;
  onTurn: (at: number) => void;
  sized?: () => HTMLElement | undefined;
  heights?: () => { from: number; to: number } | null;
  destination?: (steps: number) => number | null;
  onGrab?: () => void;
  onSettle?: (h: number) => void;
  onLand?: (h: number) => void;
};

export type SwipeState = {
  offset: Accessor<number>;
  setOffset: Setter<number>;
  carried: Accessor<Carried | null>;
  setCarried: Setter<Carried | null>;
  returning: Accessor<boolean>;
  setReturning: Setter<boolean>;
  moving: Accessor<boolean>;
  setMoving: Setter<boolean>;
  sliding: Accessor<boolean>;
  setSliding: Setter<boolean>;
  step: () => number;
  standing: () => number;
  origin: () => number;
  target: () => number | null;
  progressAt: (at: number) => number;
  track: () => HTMLElement | undefined;
  capture: () => boolean;
  watch: (el: HTMLElement, capture?: boolean) => void;
  beside: Accessor<{ at: number; left: string } | null>;
  live: Accessor<string>;
};

export type SwipeInput = {
  handlers: {
    onPointerDown: (e: PointerEvent) => void;
    onPointerMove: (e: PointerEvent) => void;
    onPointerUp: (e: PointerEvent) => void;
    onPointerCancel: (e: PointerEvent) => void;
  };
  start: (x: number, y: number, id: number) => void;
  move: (x: number, y: number, id: number) => void;
  end: (id: number, cancelled: boolean) => void;
  cancel: () => void;
  holding: () => boolean;
  delta: (x: number, y: number) => { dx: number; dy: number };
  axisOf: (dx: number, dy: number) => "x" | "y" | null;
  resetAxis: () => void;
  direction: (x: number) => 1 | -1;
  directionLast: () => 1 | -1;
  sample: (pos: number) => void;
  shiftSamples: (delta: number) => void;
  sampleCount: () => number;
  clearSamples: (pos?: number) => void;
  velocity: () => number;
};

export type SwipeMotion = {
  grab: () => void;
  land: () => void;
  settle: (steps: number) => void;
  anchor: () => number;
  moveAnchor: (delta: number) => void;
};

export type SwipeCarry = {
  move: (x: number, y: number) => void;
  decide: () => void;
};

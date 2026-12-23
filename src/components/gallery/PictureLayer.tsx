import type { Accessor, JSX } from "solid-js";
import {
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
} from "solid-js";
import { Dynamic } from "solid-js/web";
import { DIM_MS, PICTURE_FADE_MS } from "./galleryTiming";

/** What a layer does with a tap while it is up. */
export type LayerTap =
  /** The tap leaves the page. */
  | { href: string }
  /** The tap is answered here. */
  | { pick: () => void }
  /** The layer's own content answers it: a player, a control inside the layer. */
  | "itself"
  /** The layer takes the tap and sends it nowhere: the picture under it is not there to reach. */
  | "nowhere"
  /** The layer takes nothing, and the picture underneath answers. The dim over a picture on its way
   *  is drawn to be seen through. */
  | "through";

type TapShape = {
  href?: string;
  pick?: () => void;
};

function tapShape(t: LayerTap): TapShape {
  if (typeof t !== "object") return {};
  if ("href" in t) return { href: t.href };
  if ("pick" in t) return { pick: t.pick };
  return {};
}

function tapTag(shape: TapShape): "a" | "button" | "div" {
  if (shape.href) return "a";
  if (shape.pick) return "button";
  return "div";
}

function tapProps(shape: TapShape): Record<string, unknown> {
  if (shape.href)
    return { href: shape.href, target: "_blank", rel: "noopener noreferrer" };
  if (shape.pick) return { type: "button", onClick: shape.pick };
  return {};
}

/**
 * One layer over the gallery's picture: the picture's own box, the same inset, corners and pace. It
 * is laid over the picture because the picture is what holds the box's height, and a layer that took
 * the box away would take the shape of the row with it. A layer that is not up takes no tap, so a
 * fade out is a fade out and not a wall the user clicks into while it is still see-through.
 */
export function PictureLayer(props: {
  /** The layer is drawn, and takes the taps `taps` gives it. */
  up: boolean;
  taps?: LayerTap;
  /** How long arriving and leaving takes, where the caller is not on the picture's pace. */
  ms?: number;
  /** What the layer stands on: the picture's own surface by default. */
  class?: string;
  /** What the layer says to a user who cannot see it. */
  label?: string;
  /** The layer has nothing for a user who cannot see it. */
  hidden?: boolean;
  /** Extra style for the layer itself, such as a transform that follows the card. */
  style?: JSX.CSSProperties;
  children?: JSX.Element;
}): JSX.Element {
  const taps = (): LayerTap => props.taps ?? "through";
  const shape = (): TapShape => tapShape(taps());
  const drawn = () => props.up && taps() !== "through";
  return (
    <Dynamic
      component={tapTag(shape())}
      class={`absolute inset-0 overflow-hidden rounded-xl ease-out transition-opacity ${props.class ?? ""}`}
      style={{
        opacity: props.up ? 1 : 0,
        "transition-duration": `${props.ms ?? PICTURE_FADE_MS}ms`,
        "pointer-events": drawn() ? "auto" : "none",
        ...props.style,
      }}
      {...tapProps(shape())}
      aria-label={props.label}
      aria-hidden={props.hidden ? true : undefined}
    >
      {props.children}
    </Dynamic>
  );
}

/**
 * The wait over a picture: a dim, and a spinner that comes in behind it. The spinner waits the dim
 * out, so a picture that arrives while the dim is still on its way never puts two things on screen
 * for a frame.
 */
export function WaitingLayer(props: {
  /** The picture is on its way. */
  up: Accessor<boolean>;
  /** How long the dim takes to arrive, and how long the spinner waits for it. */
  ms?: number;
  /** How long the dim leaves at, where the caller leaves it at the pace of the picture that
   *  replaces it. */
  leaveMs?: number;
  /** The surface the dim is drawn on. */
  class?: string;
  /** The spinner's own box, where the wait is drawn over a bigger surface than a picture box. */
  size?: string;
}): JSX.Element {
  const up = createMemo(() => props.up());
  const ms = () => props.ms ?? DIM_MS;
  const [late, setLate] = createSignal(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  createEffect(
    on(up, (waiting) => {
      if (timer !== undefined) clearTimeout(timer);
      setLate(false);
      if (!waiting) return;
      timer = setTimeout(() => setLate(true), ms());
    }),
  );
  onCleanup(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
  return (
    <PictureLayer
      up={up()}
      ms={up() ? ms() : (props.leaveMs ?? PICTURE_FADE_MS)}
      class={`no-pick flex items-center justify-center ${
        props.class ?? "bg-white/60 dark:bg-black/40"
      }`}
      hidden
    >
      <div
        class={`spinner ease-out transition-opacity ${props.size ?? "w-6 h-6"}`}
        style={{ opacity: late() ? 1 : 0, "transition-duration": `${ms()}ms` }}
      />
    </PictureLayer>
  );
}

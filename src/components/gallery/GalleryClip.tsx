// src/components/gallery/GalleryClip.tsx - the clip of a debut: when it plays, and the box it
// plays in.
import {
  createEffect,
  createSignal,
  on,
  onCleanup,
  Show,
  type Accessor,
  type JSX,
} from "solid-js";
import { tr } from "../../i18n";
import { preloadImage } from "../../data/image";
import { playerUrl } from "../../data/debuts";
import { PictureLayer } from "./PictureLayer";

/** Where the player's frame stands. */
export type FrameState = "off" | "waiting" | "shown" | "late";

/** Whether the frame is drawn, with or without its document. */
export const frameDrawn = (frame: FrameState): boolean =>
  frame === "shown" || frame === "late";

// The frame's document cannot be read across origins: its load event is the only word this page
// gets, and a frame that never reports is let in when this timer ends.
const FRAME_LATE_MS = 8_000;

/** One listing's clip: whether it plays, and what stops it. */
/** The frame's own clock, with no opinion about when to ask. `play` mounts a frame and starts the
 *  wait, `arrive` ends it, and a frame that never reports is drawn at the end of the clock with the
 *  bar under it. Each `play` is one more ask, which is what a retry needs: the same address written
 *  back onto the frame already in the document is not a second request. */
export function createFrameClock() {
  const [frame, setFrame] = createSignal<FrameState>("off");
  const [plays, setPlays] = createSignal(0);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const play = (): void => {
    clearTimeout(timer);
    setFrame("waiting");
    timer = setTimeout(() => setFrame("late"), FRAME_LATE_MS);
    setPlays((n) => n + 1);
  };
  const stop = (): void => {
    clearTimeout(timer);
    setFrame("off");
    setPlays(0);
  };
  const arrive = (): void => {
    clearTimeout(timer);
    setFrame("shown");
  };
  onCleanup(() => clearTimeout(timer));
  return {
    frame,
    plays,
    playing: () => frame() !== "off",
    play,
    stop,
    arrive,
  };
}

/** The player's frame is cross-origin and reports only its load event, so `playing` means the frame
 *  is mounted, not that the video inside it runs. */
export function createClipPlayer(clip: {
  /** The square the user is on is the clip's own. */
  atClip: Accessor<boolean>;
  /** The square the user is on. */
  index: Accessor<number>;
  /** The first square's address, so a new album is noticed even on a square that did not move. */
  first: Accessor<string | undefined>;
  /** This listing's clip wherever its square stands, so a new listing is noticed even while the
   *  user looks at a picture. */
  bv: Accessor<string | undefined>;
  /** The cover the clip's square stands on. */
  cover: Accessor<string | undefined>;
  /** A slide or a finger holds the frame until the card lands. */
  held: Accessor<boolean>;
}) {
  const { frame, plays, playing, play, stop, arrive } = createFrameClock();

  // Each listing owns one box, so its sound stops when the page, album or listing changes.
  createEffect(
    on(
      [clip.index, clip.first, clip.bv, clip.held],
      ([, album, listing, held], was) => {
        // A new album or a new listing is a different clip, and it is not on this square.
        if (was && (was[1] !== album || was[2] !== listing)) {
          stop();
          return;
        }
        // A slide in hand says nothing has arrived yet.
        if (held) return;
        // Leaving the clip's square stops it.
        if (!clip.atClip()) {
          stop();
          return;
        }
      },
    ),
  );

  // The cover is asked for the moment its square is chosen, so the wait is never a black box.
  createEffect(
    on(clip.cover, (url) => {
      if (url) preloadImage(url);
    }),
  );

  return {
    playing,
    frame,
    plays,
    play,
    stop,
    arrive,
  };
}

/** Removing the button during a drag cancels touches in some browsers, so it stays mounted. */
export function ClipFace(props: {
  onPlay: () => void;
  up?: boolean;
  /** How long the button takes to come in or leave. */
  ms?: number;
  /** Extra style for the layer, such as a transform that follows the card. */
  style?: JSX.CSSProperties;
}) {
  const up = () => props.up ?? true;
  return (
    <PictureLayer
      up={up()}
      ms={props.ms}
      taps={{ pick: props.onPlay }}
      label={tr("detail.playDebut")}
      class="no-pick grid place-items-center"
      style={props.style}
    >
      <span class="grid h-14 w-14 place-items-center rounded-full bg-black/45 text-white">
        <svg viewBox="0 0 24 24" class="h-8 w-8" aria-hidden="true">
          <path d="M8 5v14l11-7z" fill="currentColor" />
        </svg>
      </span>
    </PictureLayer>
  );
}

/** The player over the cover the user looked at last, and the cover's own way into it.
 *
 *  The frame keeps the page's own referrer: Bilibili's CDN answers 403 to a video request that
 *  arrives with none. `no-referrer` belongs on the pictures, whose hosts refuse a foreign one. */
export function ClipLayer(props: {
  bv: string;
  playing: boolean;
  frame: FrameState;
  /** How many times this player has been asked to play. */
  plays: number;
  /** The player's document has drawn. */
  arrive: () => void;
  /** The reader asked for this clip, from the cover or from the bar. */
  onPlay: () => void;
  /** The reader tapped the band over the player: what the player's own centre button would have
   *  done. Asked only where a finger turns the page by dragging over the card. */
  onToggle?: () => void;
  /** The card carries the swipe over the player, so the band that takes it stands. */
  swipe?: boolean;
  /** The cover is this card's square. While it is not, the button stays in place and takes no tap. */
  face?: boolean;
  /** Extra style for the layer and its late bar, such as a transform that follows the card. */
  style?: JSX.CSSProperties;
}) {
  const keepFrame = () =>
    (props.face ?? true) && props.plays > 0 && props.playing;
  return (
    <>
      <Show when={keepFrame()}>
        {/* The count is the key: a new number is a new frame, which is the only way to ask a frame
            that is already in the document for its video again. */}
        <Show when={props.plays} keyed>
          {/* The layer carries the black the bars sit on, so it arrives with the frame. */}
          <PictureLayer
            up={frameDrawn(props.frame)}
            taps="itself"
            style={props.style}
          >
            <iframe
              class="relative block h-full w-full rounded-xl bg-black"
              src={playerUrl(props.bv)}
              title={tr("detail.playDebut")}
              sandbox="allow-scripts allow-same-origin allow-popups"
              allow="autoplay"
              allowfullscreen
              on:load={() => props.arrive()}
            />
            {/* The player answers touches of its own, so the card that carries a swipe over it needs
                a band of its own. It stands once the frame has drawn, since a player that has not
                started shows its own button and takes its own tap. The band stops where the player's
                controls begin, and a tap on it does what the player's centre button would have done. */}
            <Show when={props.swipe && frameDrawn(props.frame)}>
              <div
                class="pic-swipe"
                aria-hidden="true"
                onClick={() => props.onToggle?.()}
              />
            </Show>
          </PictureLayer>
        </Show>
        <Show when={props.frame === "late"}>
          {/* The bar says the frame is late without covering it: only the retry takes a tap, so a
              frame that arrives after all is still watchable while the bar stands. */}
          <div
            role="status"
            class="no-pick absolute inset-x-0 bottom-0 flex items-center justify-center gap-3
            bg-black/45 px-3 py-2 text-[12px] text-white"
            style={{ "pointer-events": "none", ...props.style }}
          >
            <span>{tr("common.loading")}</span>
            <button
              type="button"
              class="cursor-pointer text-accent active:opacity-70"
              style={{ "pointer-events": "auto" }}
              onClick={() => props.onPlay()}
            >
              {tr("common.retry")}
            </button>
          </div>
        </Show>
      </Show>
      <Show when={!keepFrame()}>
        <ClipFace
          onPlay={props.onPlay}
          up={props.face ?? true}
          ms={props.face ? undefined : 0}
          style={props.style}
        />
      </Show>
    </>
  );
}

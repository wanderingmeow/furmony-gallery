import { tr } from "../../i18n";
import { RemoteImg } from "../ui/RemoteImg";
import {
  createEffect,
  createSignal,
  Match,
  on,
  onCleanup,
  onMount,
  Show,
  Switch,
} from "solid-js";
import {
  CloseOutlined,
  ZoomInOutlined,
  ZoomOutOutlined,
} from "@ant-design/icons-svg";
import { imageReady } from "../../data/image";
import { useXGallery } from "../../stores/xReachStore";
import { WaitingLayer, PictureLayer } from "./PictureLayer";
import { BrokenMark } from "../ui/BrokenMark";
import { usePictureArrival, usePictureMark } from "./usePictureMark";
import { EdgeBands } from "./EdgeBands";
import { ClipLayer, createFrameClock, frameDrawn } from "./GalleryClip";
import type { DebutVideo } from "../../data/debuts";
import { usePanzoom } from "./usePanzoom";
import { createSwipePaging } from "./useSwipePaging";
import { createZoomGesture } from "./zoomGesture";
import { createZoomLevel } from "./zoomLevel";
import { createZoomView } from "./zoomView";
import { AntIcon } from "../ui/AntIcon";
import { watchTaps } from "../ui/tapGate";
import "./pictureCursors.css";

/** The three controls over the picture share one look. Tailwind resets a button's cursor, so the
 *  hand is spelled out in `ENABLED`. */
const CONTROL =
  "flex items-center justify-center text-white transition-[color,background-color,opacity] backdrop-blur-lg";
const ENABLED =
  "cursor-pointer bg-black/40 hover:bg-white/15 active:bg-white/25";
const DISABLED = "opacity-60 bg-black/20 text-white/40 cursor-not-allowed";

function ZoomFace(props: {
  url: string;
  clip?: DebutVideo;
  full?: string;
  sharp?: boolean;
  onFull?: (pic: HTMLImageElement) => void;
  onLoad?: (e: Event) => void;
  onError?: (e: Event) => void;
}) {
  return (
    <Switch>
      <Match when={props.clip}>
        {(one) => (
          <RemoteImg
            src={one().cover}
            class="absolute inset-0 w-full h-full object-contain"
          />
        )}
      </Match>
      <Match when={props.url}>
        <RemoteImg
          src={props.url}
          class="absolute inset-0 w-full h-full object-contain"
          onLoad={props.onLoad}
          onError={props.onError}
        />
        {/* The display element answers for its own decode. A separate preload would decode the same
            full picture twice, and the extra work lands on the frame that turns the page. */}
        <Show when={props.full && props.full !== props.url}>
          <RemoteImg
            src={props.full}
            class="absolute inset-0 w-full h-full object-contain"
            style={{ opacity: props.sharp ? "1" : "0" }}
            onLoad={(e) => {
              const pic = e.currentTarget as HTMLImageElement;
              if (pic.src === props.full) props.onFull?.(pic);
            }}
          />
        </Show>
      </Match>
    </Switch>
  );
}

export function FullScreenZoom(props: {
  imageUrl: string;
  fullUrl: string;
  count: number;
  index: () => number;
  /** The debut's clip, when this square is the clip's own. */
  clip?: DebutVideo;
  /** The neighbours the swipe brings in. Without them, the view turns with no rider. */
  urlAt?: (at: number) => string;
  fullAt?: (at: number) => string;
  clipAt?: (at: number) => DebutVideo | undefined;
  /** One square either way, from the edge of the screen. */
  onStep: (delta: number) => void;
  onClose: () => void;
}) {
  let container!: HTMLDivElement;
  let track!: HTMLDivElement;
  let stage!: HTMLDivElement;
  const MIN_SCALE = 1;
  const MAX_SCALE = 5;
  /** What a double tap at the fitted scale stands the picture at. */
  const TAP_ZOOM = 2;
  /** The black line kept between the outgoing square and the incoming one. */
  const SWIPE_GAP = 8;

  // What this square shows. The viewer asks about the address on the screen and keeps its own
  // answer, so a whole picture that never arrives is marked here, on the card behind it, or on both.
  const mark = usePictureMark(
    {
      current: () => props.imageUrl,
      shown: () => props.imageUrl,
    },
    useXGallery(),
  );
  const clock = createFrameClock();
  const faceUrl = (at: number): string =>
    props.urlAt?.(at) ?? (at === props.index() ? props.imageUrl : "");
  const faceClip = (at: number): DebutVideo | undefined =>
    props.clipAt?.(at) ?? (at === props.index() ? props.clip : undefined);
  const faceFull = (at: number): string =>
    props.fullAt?.(at) ?? (at === props.index() ? props.fullUrl : "");

  const swipe = createSwipePaging({
    width: () => container?.clientWidth || window.innerWidth,
    gap: () => SWIPE_GAP,
    index: () => props.index(),
    count: () => props.count,
    onTurn: (at) => props.onStep(at - props.index()),
  });

  // The square under the finger keeps its own kind until the slide ends. The player stays on the
  // outgoing square while the next picture rides in.
  const clipHere = (): DebutVideo | undefined => faceClip(swipe.origin());
  const view = createZoomView({
    clip: clipHere,
    marked: mark.marked,
    player: () => frameDrawn(clock.frame()),
  });
  const content = view.content;
  const playerUp = view.playerUp;
  // A cover is a picture until the frame draws. The library holds the cover, and a new square resets
  // the scale the reader left it at. The player takes over once its document is on screen.
  const still = view.still;
  const gesture = createZoomGesture(swipe);

  const zoom = usePanzoom({
    stage: () => stage,
    container: () => container,
    min: MIN_SCALE,
    max: MAX_SCALE,
    // A new square resets the transform. A square showing a player has nothing to pan, so the
    // reader does not inherit the transform left on the previous square.
    watch: () => [props.fullUrl, props.imageUrl],
    on: () => still() && !!props.imageUrl,
  });
  const scale = zoom.scale;
  const atMax = () => scale() >= MAX_SCALE - 0.01;
  const level = createZoomLevel(() => scale() <= MIN_SCALE + 0.01);

  // Only a tap on the cover asks for the frame. Leaving the clip stops it once the slide has ended.
  createEffect(
    on(
      () => [props.clip, swipe.held()] as const,
      ([one, held]) => {
        if (!one && !held) clock.stop();
      },
    ),
  );

  // The edge of the screen turns the page only while the picture stands at its fitted scale: past
  // that, a sideways drag pans the picture.
  const turns = (delta: number): boolean =>
    level.fitted() &&
    props.index() + delta >= 0 &&
    props.index() + delta < props.count;

  // The band that cannot turn takes no pointer under `pointer-events`, and this is the same answer
  // where a browser's hit testing is not in the way.
  const step = (delta: number): void => {
    if (turns(delta)) props.onStep(delta);
  };

  // The full copy stays under its own zero until that element has pixels. A page turned in the
  // viewer keeps the smaller copy, so nothing waits on a full picture it has not asked for.
  const [sharp, setSharp] = createSignal(false);
  const [waiting, setWaiting] = createSignal(false);
  const arrival = usePictureArrival(mark, {
    // The square answered one way or the other, so the wait over it is over.
    drawn: () => setWaiting(false),
  });
  createEffect(
    on(
      () => props.imageUrl,
      (url) => setWaiting(!!url && !imageReady(url)),
    ),
  );

  // Panzoom drives the wrapper that holds both layers. At 3x the new pixels land on the old ones,
  // so the swap moves nothing.
  let fullGen = 0;
  createEffect(
    on([() => props.fullUrl, () => props.imageUrl], () => {
      fullGen++;
      setSharp(false);
    }),
  );
  // The display element decodes its own full picture before it takes the place of the smaller copy.
  // An offscreen image would decode the same pixels a second time when the display element drew.
  const revealFull = (pic: HTMLImageElement): void => {
    const at = fullGen;
    const show = (): void => {
      if (at === fullGen) setSharp(true);
    };
    if (!pic.decode) return show();
    void pic.decode().then(show, () => {});
  };

  // One tap on the picture closes the viewer while the picture stands at its fitted scale, where the
  // cursor asks for it to close. Past that scale the cursor is the hand, and a tap belongs to the
  // pan: the way out is the close control or Escape. The controls stand outside the stage, so
  // anything inside it is the picture.
  //
  // A double tap doubles the picture around the point it landed on, and takes it back to the fitted
  // scale from any other scale.
  //
  // Both gestures start the same way, so the first tap waits out the window a second one arrives in:
  // the close costs that much, and nothing else does.
  onCleanup(
    watchTaps({
      owns: (target) => target === container || stage.contains(target as Node),
      onTap: () => {
        if (level.fitted()) props.onClose();
      },
      onDoubleTap: (x, y) =>
        zoom.zoomToPoint(level.fitted() ? TAP_ZOOM : MIN_SCALE, x, y),
    }),
  );

  // The viewer turns pages only at the fitted scale. Past it, a sideways drag belongs to Panzoom.
  // These listeners sit on the window in the capture phase, because the library stops pointer
  // events from leaving the picture.
  onMount(() => {
    // The moving layer is found by the same attribute the settle animation names.
    track = container.querySelector<HTMLDivElement>("[data-zoom-track]")!;
    swipe.watch(track, true);
    let coverPressed = false;
    let coverDragged = false;
    let coverClick: ((e: MouseEvent) => void) | undefined;
    let coverTimer: ReturnType<typeof setTimeout> | undefined;
    const clearCoverClick = (): void => {
      if (coverClick) window.removeEventListener("click", coverClick, true);
      if (coverTimer !== undefined) clearTimeout(coverTimer);
      coverClick = undefined;
      coverTimer = undefined;
    };
    const onDown = (e: PointerEvent): void => {
      const target = e.target;
      const onControl =
        target instanceof Element && target.closest("button, .pic-edge");
      // The clip's cover is a button, but a finger must be able to slide from it. A tap still
      // reaches the button and asks for the player.
      const onCover =
        target instanceof Element &&
        target.closest(`[aria-label="${tr("detail.playDebut")}"]`);
      if (
        !level.fitted() ||
        e.pointerType !== "touch" ||
        (onControl && !onCover) ||
        !gesture.press(e)
      )
        return;
      coverPressed = !!onCover;
      coverDragged = false;
      clearCoverClick();
      if (coverPressed) {
        coverClick = (event) => {
          clearCoverClick();
          if (!coverDragged) return;
          event.preventDefault();
          event.stopPropagation();
        };
        window.addEventListener("click", coverClick, true);
        coverTimer = setTimeout(clearCoverClick, 600);
      }
    };
    const onMove = (e: PointerEvent): void => {
      if (!level.fitted()) return;
      const turned = gesture.move(e);
      if (coverPressed && Math.abs(swipe.offset()) > 4) coverDragged = true;
      // Only a move that has become a page turn stays away from Panzoom. A pinch keeps its moves.
      if (turned) e.stopImmediatePropagation();
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointermove", onMove, true);
    onCleanup(() => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointermove", onMove, true);
      clearCoverClick();
    });

    // Keys are bound on the document, so they answer whoever holds the focus.
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "x" || e.key === "X") props.onClose();
      else if (e.key === "+" || e.key === "=" || e.key === "Add") zoom.zoomIn();
      else if (e.key === "-" || e.key === "_" || e.key === "Subtract")
        zoom.zoomOut();
    };
    document.addEventListener("keydown", handler);
    onCleanup(() => document.removeEventListener("keydown", handler));
  });

  // The overlay is z-[70], above the sheet's z-[60]: it opens from inside the sheet and has to cover it.
  return (
    <div
      ref={container}
      // draw/pinchLock.ts cancels a second finger everywhere else; panzoom reads its own.
      data-pinch-ok=""
      class={`zoom-box fixed inset-0 z-[70] bg-black flex items-center justify-center
        ${playerUp() ? "clip-up" : ""} ${content() === "mark" ? "marked" : ""}`}
      data-zoomed={level.fitted() ? undefined : ""}
    >
      {/* Panzoom owns the inner transform, so the finger carries this outer layer. The controls and
          the counter stay put while the picture moves. */}
      <div
        data-zoom-track=""
        class="absolute inset-0 bg-black no-pick"
        style={{ transform: `translateX(${swipe.offset()}px)` }}
      >
        {/* Panzoom styles the element above its stage. This wrapper takes those styles, so the
            moving layer can show the square riding in beside it. */}
        <div class="absolute inset-0">
          <div ref={stage} class="relative w-full h-full">
            <ZoomFace
              url={faceUrl(swipe.origin())}
              clip={faceClip(swipe.origin())}
              full={
                swipe.origin() === props.index()
                  ? faceFull(swipe.origin())
                  : undefined
              }
              sharp={sharp()}
              onFull={revealFull}
              onLoad={
                swipe.origin() === props.index() ? arrival.onLoad : undefined
              }
              onError={
                swipe.origin() === props.index() ? arrival.onError : undefined
              }
            />
            <Show when={sharp()}>
              <RemoteImg
                src={faceFull(swipe.origin())}
                class="absolute inset-0 w-full h-full object-contain"
              />
            </Show>
          </div>
        </div>

        <Show when={swipe.aside() !== null}>
          <div
            class="absolute inset-0"
            style={{ transform: `translateX(${swipe.live()})` }}
          >
            {/* The incoming square owns its black. A picture still in the network must not show the
                square that the reader is carrying away. */}
            <Show when={!imageReady(faceUrl(swipe.aside()!))}>
              <div class="absolute inset-0 bg-black" />
            </Show>
            <ZoomFace
              url={faceUrl(swipe.aside()!)}
              clip={faceClip(swipe.aside()!)}
              onLoad={
                swipe.aside() === props.index() ? arrival.onLoad : undefined
              }
              onError={
                swipe.aside() === props.index() ? arrival.onError : undefined
              }
            />
          </div>
        </Show>

        {/* The way out of a picture that will not come. The layer takes no tap of its own, so the view
          still closes under a finger, and the link is the one part that answers. */}
        <PictureLayer
          up={content() === "mark"}
          taps={mark.said() === "refused" ? { href: props.fullUrl } : "nowhere"}
          label={
            mark.said() === "refused" ? tr("detail.openPicture") : undefined
          }
          class="bg-black"
          hidden={content() !== "mark"}
        >
          <BrokenMark size="3rem" withReason why={mark.said()} />
        </PictureLayer>

        {/* The player stands on the black of the view, and the view keeps its own taps: a tap on the
          frame belongs to the frame, and a tap on the bars beside it closes the view. */}
        <Show when={clipHere()}>
          {(one) => (
            <ClipLayer
              bv={one().bv}
              playing={clock.playing()}
              frame={clock.frame()}
              plays={clock.plays()}
              arrive={clock.arrive}
              onPlay={clock.play}
              onToggle={() => (clock.playing() ? clock.stop() : clock.play())}
              held={swipe.held()}
              swipe
            />
          )}
        </Show>

        {/* The wait takes no tap, so the view still closes under a finger. The player has its own bar
          for a frame that is late. */}
        <WaitingLayer
          up={() => waiting() && still()}
          class="bg-black/60"
          size="w-9 h-9"
        />
      </div>

      {/* The outer quarter of the screen turns the page, the same bands the gallery's picture box
          draws. They stand outside the moving layer, so a tap on one is not the tap that closes the
          view. */}
      <EdgeBands turns={turns} onStep={step} />

      <button
        class={`${CONTROL} ${ENABLED} absolute w-11 h-11 rounded-full
        top-[calc(1rem+var(--safe-top))] left-[calc(1rem+var(--safe-left))]`}
        onClick={() => props.onClose()}
        aria-label={tr("zoom.close")}
        title={tr("zoom.close")}
      >
        <AntIcon icon={CloseOutlined} size={22} />
      </button>

      {/* A clip keeps its cover, not the picture's controls. */}
      <Show when={content() === "picture"}>
        <div
          class="absolute flex flex-col gap-2 bottom-[calc(1.5rem+var(--safe-bottom))]
          right-[calc(1.5rem+var(--safe-right))]"
        >
          <button
            class={`${CONTROL} w-9 h-9 rounded ${atMax() ? DISABLED : ENABLED}`}
            disabled={atMax()}
            aria-label={tr("zoom.in")}
            title={tr("zoom.in")}
            onClick={() => zoom.zoomIn()}
          >
            <AntIcon icon={ZoomInOutlined} size={20} />
          </button>
          <button
            class={`${CONTROL} w-9 h-9 rounded ${
              level.fitted() ? DISABLED : ENABLED
            }`}
            disabled={level.fitted()}
            aria-label={tr("zoom.out")}
            title={tr("zoom.out")}
            onClick={() => zoom.zoomOut()}
          >
            <AntIcon icon={ZoomOutOutlined} size={20} />
          </button>
        </div>
      </Show>

      {/* The bar for a late frame takes the bottom of the screen, so the count stands aside. */}
      <Show when={props.count > 1 && !(clipHere() && clock.frame() === "late")}>
        <span
          class="pointer-events-none backdrop-blur-lg absolute left-1/2 -translate-x-1/2 px-2 py-1
          rounded bg-black/50 text-white text-xs bottom-[calc(1.5rem+var(--safe-bottom))]"
        >
          {props.index() + 1} / {props.count}
        </span>
      </Show>
    </div>
  );
}

import { Match, Show, Switch, untrack } from "solid-js";
import { tr } from "../../i18n";
import { RemoteImg } from "../ui/RemoteImg";
import { onImageError } from "../../data/image";
import { isClip } from "./slots";
import { sideOf } from "./swipeMath";
import { BrokenMark } from "../ui/BrokenMark";
import { PictureLayer, WaitingLayer } from "./PictureLayer";
import { PICTURE_FADE_MS } from "./galleryTiming";
import { ART_PLACEHOLDER } from "../ui/boxes";
import { ClipLayer, frameDrawn } from "./GalleryClip";
import { GallerySkeleton } from "./GallerySkeleton";
import { GalleryStrip } from "./GalleryStrip";
import { EdgeBands } from "./EdgeBands";
import type { GallerySession } from "./useGallerySession";
import "./pictureCursors.css";

const PILL =
  "pic-pill no-pick absolute left-1/2 -translate-x-1/2 -top-8 px-2 py-0.5 rounded-md bg-black/50 text-white text-[11px]";

/** `role=status` makes the counter speak again after a turn. */
function PositionPill(props: { at: number; total: number }) {
  return (
    <span class={PILL} role="status">
      <span class="sr-only">
        {tr("detail.positionOf", props.at + 1, props.total)}
      </span>
      <span aria-hidden="true">
        {props.at + 1} / {props.total}
      </span>
    </span>
  );
}

/** The carried square's counter stays out of the live region so a turn is spoken once. */
function PositionEcho(props: { at: number; total: number }) {
  return (
    <span class={PILL} aria-hidden="true">
      {props.at + 1} / {props.total}
    </span>
  );
}

export function GalleryCard(props: { session: GallerySession }) {
  const s = untrack(() => props.session);
  // The clip layer stays mounted in the picture box and is translated over the card that holds the
  // clip, so the player's frame is not rebuilt when the finger carries the clip away.
  const originIsClip = () => isClip(s.props.slots[s.swipe.origin()]);
  const besideClip = () => s.swipe.aside() !== null && originIsClip();
  const clipOnCard = () => s.atClip() || besideClip();
  const counter = () => {
    if (!besideClip()) return undefined;
    const at = s.swipe.aside()!;
    const sign = at > s.swipe.origin() ? 1 : -1;
    const gap = s.swipe.gap();
    return `translateX(${sideOf(-sign as 1 | -1, gap)})`;
  };
  return (
    <>
      <Switch fallback={<div class={`bg-surface-2 ${ART_PLACEHOLDER}`} />}>
        <Match when={s.flow.state().type === "skeleton"}>
          <GallerySkeleton
            thumbs={s.props.slots.length}
            maxH={s.cap()}
            bleed={s.bleed()}
            onHeight={s.onSkeletonHeight}
          />
        </Match>
        <Match when={s.count() > 0}>
          <div>
            <div
              class="pic-card no-pick relative"
              ref={s.swipe.watch}
              style={{ transform: `translateX(${s.swipe.offset()}px)` }}
              onPointerDown={(e) => s.swipe.onPointerDown(e)}
              onPointerMove={(e) => s.swipe.onPointerMove(e)}
              onPointerUp={(e) => s.swipe.onPointerUp(e)}
              onPointerCancel={(e) => s.swipe.onPointerCancel(e)}
            >
              <div
                class="pic-live"
                style={{
                  transform: `translateX(${s.swipe.live()})`,
                  position: "relative",
                  "z-index": 1,
                }}
              >
                <div
                  class={`pic-box relative ${frameDrawn(s.clip.frame()) ? "clip-up" : ""}`}
                  ref={s.pic.watchWidth}
                >
                  <Show when={s.shown()}>
                    <RemoteImg
                      src={s.blankOld() ? undefined : s.shown()}
                      ref={s.watchSized}
                      class="w-full object-contain rounded-xl bg-surface"
                      style={{
                        ...s.pic.picBox(),
                        transition: s.pic.picMove(),
                        opacity:
                          s.emptyIncoming() || !s.drawn() || s.mark.marked()
                            ? 0
                            : 1,
                        visibility: s.emptyIncoming() ? "hidden" : "visible",
                      }}
                      onTransitionEnd={(e) => {
                        if (e.propertyName === "height")
                          s.props.onPicHeightChange?.();
                      }}
                      onClick={() => s.tapped()}
                      onLoad={s.arrival.onLoad}
                      onError={s.arrival.onError}
                    />
                  </Show>
                  {/* The incoming square keeps its own picture while the card returns. The main
                      picture has already switched to the square the card is going back to, so the
                      incoming one rides over it until the bounce ends. */}
                  <Show when={s.swipe.returning() && s.swipe.aside() !== null}>
                    <RemoteImg
                      src={s.props.slots[s.swipe.aside()!]?.url ?? ""}
                      class="absolute inset-0 w-full h-full object-contain rounded-xl bg-surface pointer-events-none"
                      style={{ "z-index": 1 }}
                      aria-hidden="true"
                      onError={onImageError}
                    />
                  </Show>
                  <PictureLayer
                    up={s.content() === "mark"}
                    taps={
                      s.mark.said() === "refused"
                        ? { href: s.current() }
                        : "nowhere"
                    }
                    label={
                      s.mark.said() === "refused"
                        ? tr("detail.openPicture")
                        : undefined
                    }
                    class="bg-surface"
                    ms={s.swipe.held() ? 0 : undefined}
                    hidden={s.content() !== "mark"}
                  >
                    <BrokenMark size="2.5rem" withReason why={s.mark.said()} />
                  </PictureLayer>
                  <Show when={s.emptyIncoming()}>
                    <div class="absolute inset-0 rounded-xl bg-surface" />
                  </Show>
                  <Show when={s.overlay()}>
                    {(next) => (
                      <PictureLayer
                        up={next().ready}
                        taps={{ pick: () => s.tapped() }}
                        class="bg-surface"
                        hidden
                      >
                        <RemoteImg
                          src={next().src}
                          class="w-full h-full object-contain"
                          onError={onImageError}
                        />
                      </PictureLayer>
                    )}
                  </Show>
                  <Show when={s.listingClip()}>
                    {(one) => (
                      <ClipLayer
                        bv={one().bv}
                        playing={s.playing()}
                        frame={s.clip.frame()}
                        plays={s.clip.plays()}
                        arrive={s.clip.arrive}
                        onPlay={s.clip.play}
                        face={clipOnCard()}
                        swipe
                        style={{ transform: counter() }}
                      />
                    )}
                  </Show>
                  <EdgeBands turns={s.turns} onStep={s.step} />
                  <WaitingLayer
                    up={s.waiting}
                    leaveMs={PICTURE_FADE_MS}
                    class={
                      s.emptyIncoming() || s.blankOld()
                        ? "bg-surface"
                        : undefined
                    }
                  />
                </div>
                <div class="relative h-0">
                  <PositionPill at={s.shownAt()} total={s.count()} />
                </div>
              </div>
              <Show when={s.swipe.beside()}>
                {(one) => (
                  <div
                    class="pic-beside absolute inset-y-0 w-full"
                    style={{ left: one().left }}
                  >
                    <Show when={!s.carry.originEmpty()}>
                      <RemoteImg
                        src={s.props.slots[one().at]?.url ?? ""}
                        class="w-full h-full object-contain rounded-xl bg-surface"
                      />
                    </Show>
                    <Show when={s.carry.originEmpty()}>
                      <div class="absolute inset-0 rounded-xl bg-surface" />
                      <WaitingLayer up={() => true} class="bg-surface" />
                    </Show>
                    <Show when={s.carry.originMark()}>
                      {(why) => (
                        <PictureLayer up taps="nowhere" class="bg-surface">
                          <BrokenMark size="2rem" withReason why={why()} />
                        </PictureLayer>
                      )}
                    </Show>
                    <div class="absolute inset-x-0 bottom-0 h-0">
                      <PositionEcho at={one().at} total={s.count()} />
                    </div>
                  </div>
                )}
              </Show>
            </div>
            <GalleryStrip
              slots={s.props.slots}
              index={() => s.props.index()}
              playing={s.playing}
              gallery={s.gallery}
              onShow={s.show}
              onAsk={s.ask}
              bleed={s.bleed}
            />
          </div>
        </Match>
      </Switch>
    </>
  );
}

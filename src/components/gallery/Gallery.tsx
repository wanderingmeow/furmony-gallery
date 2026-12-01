import type { GallerySlot } from "./slots";
import { GalleryCard } from "./GalleryCard";
import { useGallerySession } from "./useGallerySession";

export function Gallery(props: {
  /** The squares in the order a user swipes them, with the clip's own square standing among them.
   *  See `slots.ts` for what that square costs and why it is not asked for up front. */
  slots: GallerySlot[];
  index: () => number;
  setIndex: (i: number) => void;
  onOpenFull: () => void;
  /** The tallest picture this may take. Detail passes what the screen leaves; 400 is the ceiling for
   *  a caller that does not. */
  maxH?: number;
  /** Stand at the height the screen gives, whatever the shape of the picture. A switch then keeps
   *  the height of the card around this where it is. */
  holdHeight?: boolean;
  /** The picture settled at a different height, so the card around it has to measure again. */
  onPicHeightChange?: () => void;
  /** How far the strip runs past the card's padding to the screen edge. */
  bleed?: () => number;
  /** The space this card keeps to each side of the room it stands in. Two cards side by side keep
   *  twice this, so the space between them matches the space at either edge. */
  gap?: () => number;
  /** The height the clip is played at. It is taller than the height a still is allowed to stand at,
   *  because a clip is watched and the table under it can wait below the fold. */
  clipMaxH?: number;
}) {
  const session = useGallerySession(props);
  return <GalleryCard session={session} />;
}

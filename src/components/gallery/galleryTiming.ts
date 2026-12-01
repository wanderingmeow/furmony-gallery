// One clock for the gallery's visual transitions. A strip pick and its height change start and end
// together; the flow leaves a little room after the fade before it drops the layer.

/** The fade a picture layer and its height take to arrive or leave. */
export const PICTURE_FADE_MS = 300;

/** The dim behind the spinner. */
export const DIM_MS = 300;

/** The wait after the fade before the flow lets the layer go. */
export const FADE_SETTLE_MS = PICTURE_FADE_MS + 20;

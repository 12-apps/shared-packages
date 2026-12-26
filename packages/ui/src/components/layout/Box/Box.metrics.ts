/**
 * `doneRing`: a ring of the theme's `success` that grows `width` px out of the
 * box's edge at `alpha`, reached `peakAt` of the way through the run, then
 * shrinks back to nothing as it fades. One run, both renderers.
 */
export const BOX_DONE_RING = {
  width: 4,
  alpha: 0.35,
  durationMs: 750,
  /** The fraction of the run at which the ring is widest and strongest. */
  peakAt: 0.3,
} as const;

/** `transition`: one named change, the properties it eases and for how long (web; native draws the end state at once). */
export const BOX_TRANSITION = {
  durationMs: 200,
  properties: { colors: ['border-color', 'background-color'], spacing: ['padding'] },
} as const;

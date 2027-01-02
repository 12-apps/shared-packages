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
  properties: {
    colors: ['border-color', 'background-color'],
    spacing: ['padding'],
    filter: ['filter'],
    lift: ['border-color', 'background-color', 'box-shadow', 'transform'],
  },
} as const;

/** `hover.lift`: how far up the box is drawn, in px, and the step of the theme's shadows under it. */
export const BOX_LIFT = { rise: 3, elevation: 3 } as const;

/** One shadow: how far aside and down it falls, its blur, in px, and the strength of its ink. */
export interface BoxShadowStep {
  readonly x?: number;
  readonly y: number;
  readonly blur: number;
  readonly strength: number;
}

/** `shadow`: every step. */
export const BOX_SHADOW = {
  xs: { y: 1, blur: 2, strength: 0.05 },
  sm: { y: 1, blur: 4, strength: 0.2 },
  'md-tight': { y: 2, blur: 6, strength: 0.18 },
  'md-faint': { y: 2, blur: 8, strength: 0.08 },
  'md-soft': { y: 2, blur: 8, strength: 0.2 },
  md: { y: 2, blur: 8, strength: 0.22 },
  'md-strong': { y: 2, blur: 8, strength: 0.25 },
  'md-left': { x: -2, y: 0, blur: 6, strength: 0.22 },
  'md-right': { x: 2, y: 0, blur: 6, strength: 0.22 },
  lg: { y: 12, blur: 18, strength: 0.3 },
} as const satisfies Record<string, BoxShadowStep>;

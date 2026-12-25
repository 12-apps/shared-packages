import type { CornerSealOrigin, CornerSealPhase } from './CornerSeal.base';

/** The seal hangs tilted this far, anticlockwise. */
export const CORNER_SEAL_TILT_DEG = -12;
/** The seal sits over its parent's own content. */
export const CORNER_SEAL_Z_INDEX = 1;
/** The tilt's origin when the caller names none: the seal's centre. */
export const CORNER_SEAL_ORIGIN: CornerSealOrigin = { x: 50, y: 50 };

/** The shadow that follows the drawing's outline (web): 2px down, 3px soft, the theme's black at a quarter. */
export const CORNER_SEAL_SHADOW = { offsetY: 2, blur: 3, alpha: 0.25 } as const;

/** The pop-in: from a third of its size and unseen, past its size and back (the curve overshoots). */
export const CORNER_SEAL_IN = {
  durationMs: 800,
  curve: [0.3, 1.6, 0.5, 1],
  fromScale: 0.3,
} as const;

/** The leave: down to a fifth of its size while it fades, for as long as the caller says. */
export const CORNER_SEAL_LEAVE = { toScale: 0.2 } as const;

/**
 * The exit hop: a lift that straightens and swells the seal (`peak`, at
 * `peakAt` of the run), then a throw up and to the right that turns, shrinks
 * and fades it (`end`). Distances in px.
 */
export const CORNER_SEAL_EXIT = {
  durationMs: 750,
  peakAt: 0.3,
  peak: { x: 0, y: -12, rotateDeg: -2, scale: 1.12 },
  end: { x: 24, y: -56, rotateDeg: 22, scale: 0.55 },
} as const;

/** The movement a seal plays, which is not its phase: an arriving seal is `shown`. */
export type CornerSealMotion = 'none' | 'in' | 'leave' | 'exit';

export interface CornerSealMotionInput {
  phase: CornerSealPhase;
  entrance: boolean;
  popIn: boolean;
  leaveMs: number | undefined;
}

/** Which movement the props ask for, before the person's own wish for less motion is read. */
export function cornerSealMotion({ phase, entrance, popIn, leaveMs }: CornerSealMotionInput): CornerSealMotion {
  if (phase === 'exiting') return 'exit';
  if (phase === 'leaving') return leaveMs !== undefined && leaveMs > 0 ? 'leave' : 'none';
  return entrance && popIn ? 'in' : 'none';
}

/** The origin as a CSS and React Native `transformOrigin`: two percentages. */
export function cornerSealOrigin(origin: CornerSealOrigin = CORNER_SEAL_ORIGIN): string {
  return `${origin.x}% ${origin.y}%`;
}

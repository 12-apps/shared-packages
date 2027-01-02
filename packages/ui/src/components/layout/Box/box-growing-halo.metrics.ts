import type { BoxBackgroundStep } from './Box.base';

/** How a `growingHalo` asks for the eye, from the quietest to the most pressing. */
export type HaloPace = 'soft' | 'strong' | 'urgent';

/** One pace: how far a disc grows, how strong it starts, how long it takes, and when each disc starts. */
export interface GrowingHaloPace {
  readonly scale: number;
  readonly alpha: number;
  readonly durationMs: number;
  /** One disc for each, in the order they start. */
  readonly delaysMs: readonly number[];
}

/**
 * `growingHalo`: each disc starts at the size of its box and fades to nothing
 * as it grows, eased out, again and again. With two, the second starts half a
 * lap after the first, so one is always on its way out.
 */
export const GROWING_HALO: Record<HaloPace, GrowingHaloPace> = {
  soft: { scale: 1.4, alpha: 0.3, durationMs: 3000, delaysMs: [0] },
  strong: { scale: 1.9, alpha: 0.55, durationMs: 1800, delaysMs: [0, 900] },
  urgent: { scale: 1.9, alpha: 0.55, durationMs: 1000, delaysMs: [0, 500] },
};

/** The point a disc grows from: its middle, or the side that lies against an edge of the screen. */
export type HaloOrigin = 'center' | 'left' | 'right';

export interface GrowingHaloOptions {
  /** Defaults to `soft`. */
  pace?: HaloPace;
  /** Defaults to `center`. */
  from?: HaloOrigin;
  /** The role's step the discs are filled with, as a `Box`'s `bgStep`. Defaults to `main`. */
  step?: BoxBackgroundStep;
}

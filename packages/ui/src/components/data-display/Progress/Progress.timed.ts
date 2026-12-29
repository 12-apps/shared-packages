import type { ProgressBaseProps } from './Progress.base';
import type { ColorValue } from '../../../tokens/vocabulary';

/** What a bar that fills by itself needs from the caller. */
export type TimedFill = Pick<ProgressBaseProps, 'fillMs' | 'paused' | 'track'>;

/**
 * How many steps the bar takes when the person asked for less motion: one a
 * second, and at least one. It never glides, and a pause still holds its place.
 */
export const timedFillSteps = (fillMs: number): number => Math.max(1, Math.round(fillMs / 1000));

/** The colour name of the track, or undefined for the bar's own hue at a tenth. */
export const timedTrack = (track: TimedFill['track']): ColorValue | 'divider' | undefined =>
  track === true ? 'divider' : track || undefined;

import type { StatusMarkTone } from './StatusMark.base';

/** The diameter of a mark that carries a glyph, in design px. */
export const STATUS_MARK_SIZE = 22;
/** The diameter of a dot, in design px. */
export const STATUS_DOT_SIZE = 8;
/** The glyph's size against the circle's: 13px in a 22px mark. */
export const STATUS_MARK_GLYPH_RATIO = 13 / 22;
/** The glyph is drawn bold. */
export const STATUS_MARK_GLYPH_WEIGHT = 700;
/**
 * How much of the signal's `main` the soft ground carries over the paper: the
 * same figure as `SOFT_SIGNAL_OPACITY` in `tokens/surfaces.ts`, which the
 * native renderer cannot import (it types itself on MUI's theme).
 */
export const STATUS_MARK_SOFT_OPACITY = 0.08;

/** The diameter a mark draws at: the caller's, else the default for its kind. */
export function statusMarkSize(size: number | undefined, glyph: string | undefined): number {
  if (size !== undefined) return size;
  return glyph === undefined || glyph === '' ? STATUS_DOT_SIZE : STATUS_MARK_SIZE;
}

/** The glyph's font size for a circle of `size`. */
export function statusMarkGlyphSize(size: number): number {
  return Math.round(size * STATUS_MARK_GLYPH_RATIO);
}

/** The signal tones: the ones with a soft ground of their own. */
export type StatusMarkSignal = Extract<StatusMarkTone, 'success' | 'warning' | 'error' | 'info'>;

export function isSignalTone(tone: StatusMarkTone): tone is StatusMarkSignal {
  return tone === 'success' || tone === 'warning' || tone === 'error' || tone === 'info';
}

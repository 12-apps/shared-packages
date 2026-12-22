import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';

/** The numbers both `Drawer` renderers draw from, in px and `theme.spacing` units. */

/** A side drawer's width when the caller names none. */
export const DRAWER_WIDTH = 280;

/** MUI's `theme.shadows[16]`, the elevation a temporary drawer's paper rests at. */
export const DRAWER_PAPER_SHADOW = ELEVATION_SHADOWS[16];

/**
 * `glass`: a 0.1 wash of the paper behind a 20px blur, inside a primary hairline.
 * Native has no blur to hide the page's words, so its wash is nearly opaque.
 */
export const DRAWER_GLASS = {
  backgroundAlpha: 0.1,
  nativeBackgroundAlpha: 0.95,
  blurPx: 20,
  borderAlpha: 0.2,
  shadow: { offsetY: 8, blurRadius: 32, alpha: 0.1 },
} as const;

/**
 * 12px above and below: the close button is 40px tall, so the header lands on
 * its own 64px minimum instead of 72 — the height of the page header beside a
 * docked drawer (FUT-3476).
 */
export const DRAWER_HEADER = {
  minHeight: 64,
  paddingUnits: { vertical: 1.5, horizontal: 2 },
} as const;

export const DRAWER_CONTENT_PADDING_UNITS = 2;

/** Native only: the px of itself the content keeps, however little room is left around it. */
export const DRAWER_CONTENT_MIN_HEIGHT = 120;

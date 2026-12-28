/**
 * The row gap each density tile's preview draws, in design px (a web `rem` is
 * this / 16, a native prop takes it as is), so both builds draw the same tiles.
 */
export const DENSITY_PREVIEW_GAP = { compact: 2, cozy: 5, comfortable: 8 } as const;

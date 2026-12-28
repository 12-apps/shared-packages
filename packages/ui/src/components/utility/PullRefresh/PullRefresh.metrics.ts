/** The chip, in dp on a device; the web reads its sizes through the theme. */
export const PULL_REFRESH = {
  chip: 36,
  glyph: 20,
  stroke: 2,
  /** Index into MUI's shadows. */
  elevation: 3,
  settleMs: 180,
  turnMs: 120,
  spinMs: 700,
} as const;

/** In the 24-unit box, stroked. The arc is open, so it reads as motion even in one frame. */
export const PULL_REFRESH_GLYPH = {
  arrow: 'M12 4v14m0 0 5-5m-5 5-5-5',
  arc: 'M12 4a8 8 0 1 0 8 8',
} as const;

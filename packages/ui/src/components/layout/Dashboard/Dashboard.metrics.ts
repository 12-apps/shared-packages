/**
 * THE DASHBOARD'S NUMBERS, READ BY THE NATIVE BUILD (the web states them in its
 * `sx`): the gap between parts, the header row's gap and floor, the title's
 * weight and right margin.
 */
export const DASHBOARD_GAP_UNITS = 2;
export const DASHBOARD_HEADER = {
  gapUnits: 1,
  minHeight: 40,
  titleWeight: '600',
  titleEndUnits: 0.5,
} as const;

/** The `[i]` of `Dashboard.Info`, MUI's small icon button reached by a 44px touch, and its paper. */
export const DASHBOARD_INFO = {
  icon: 20,
  pad: 5,
  tap: 44,
  paper: 360,
  /** The paper is never wider than this share of the window. */
  paperShare: 0.9,
  padX: 2,
  padY: 1.5,
  headGap: 1,
  titleWeight: '600',
  bodySize: 14,
} as const;

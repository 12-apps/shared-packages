/** What both renderers draw the area with. Lengths are design px. */
export const SCROLL_AREA = {
  /** How far down the scroll-to-top button appears, unless the caller says. */
  threshold: 100,
  /** The least height the empty state is centred in. */
  emptyMinHeight: 200,
  /** The content's strength while it loads, on the web. */
  loadingOpacity: 0.5,
  /** The ring of a focused area, drawn inside its edge. */
  focusRing: { width: 2, offset: -2 },
  /** The scroll-to-top button's distance from the area's corner. */
  buttonInset: 16,
  /** The strength of the glass button's colour, at rest and under the mouse. */
  glass: { rest: 0.2, hover: 0.3 },
} as const;

/**
 * The native content's strength while it loads: the least, to two places, at
 * which the area's own text keeps 4.5:1. The light empty state sets it: the
 * same text at 0.89 has 4.48:1.
 */
export const NATIVE_LOADING_OPACITY = 0.9;

/** How far a browser scrolls for one press of an arrow key, in px. */
export const ARROW_KEY_STEP = 40;

/** The native scroll-to-top button: MUI's small `Fab`, its `Zoom` times, and a 44 dp touch area. */
export const SCROLL_TO_TOP = { size: 40, hitSlop: 2, enterMs: 225, leaveMs: 195 } as const;

/**
 * What a size number means: 1 or less (but not 0) is a share of the parent, as
 * MUI's `sx` reads it, given here in percent; any other number is a length.
 */
export const sharePercent = (value: number): `${number}%` | null =>
  value <= 1 && value !== 0 ? `${value * 100}%` : null;

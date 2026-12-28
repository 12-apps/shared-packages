/** The box's own defaults, in design px: where it starts, and its clamp. */
export const DEFAULT_BOX_PX = { start: 200, min: 50, max: 1000 } as const;

/** What both renderers draw the box and its handles with. Lengths are design px. */
export const RESIZABLE = {
  /** The box's corner, in `theme.spacing` units. */
  radiusUnits: 0.5,
  /** The line along an edge, and the dot on a corner. */
  bar: 4,
  dot: 8,
  /** How strong a handle's colour is under the mouse; a device has none, so there it always is. */
  hoverOpacity: 0.3,
  /** The same while it is dragged. */
  activeOpacity: 0.5,
} as const;

/** What a finger needs and a mouse does not, in dp. */
export const RESIZABLE_TOUCH = {
  /** The side of a handle's touch area, laid outside the box so it never covers the content. */
  area: 44,
  /** From the box's edge to the middle of the mark, so a finger aimed at the mark lands in the area. */
  markCentre: 10,
  /** What one screen-reader step or one arrow moves, as a share of the way from min to max. */
  stepShare: 0.05,
  /** The line around the handle a keyboard is on, drawn inside its touch area. */
  focusRing: 2,
} as const;

/**
 * The marker's and the grip's sizes, in design px (a web `rem` is this / 16,
 * a native style takes it as is), so both builds draw the same thing.
 */
export const DRAG_METRICS = {
  /** The drop marker's thickness. */
  markerThickness: 3,
  /** How far the marker sits past the card's edge, to centre it on the gap. */
  markerOffset: 2,
  /** Over the card's content and its neighbours' edges. */
  markerLayer: 2,
  /** One dot of the six-dot grip. */
  dot: 3,
  /** The gap between the grip's dots. */
  dotGap: 2,
} as const;

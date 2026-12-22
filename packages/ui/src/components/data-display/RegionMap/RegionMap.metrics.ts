/**
 * THE NUMBERS BOTH `RegionMap` RENDERERS DRAW WITH, in px unless named a share.
 *
 * A stroke and its dash are screen px whatever the zoom (`non-scaling-stroke`);
 * a `...Share` is a fraction of the view's width, so it grows with the drawing.
 */
export const REGION_MAP_METRICS = {
  /** Strokes, and the dash pattern of the dashed ones. */
  area: { stroke: 1 },
  excluded: { stroke: 1.5 },
  highlight: { stroke: 2.5, fillAlpha: 0.3 },
  circle: { stroke: 1.75, dash: '7 5' },
  pinCircle: { stroke: 2.25, fillAlpha: 0.06 },
  ghost: { stroke: 1.5, ringDash: '6 5', lineDash: '4 4', dotStroke: 2, dotDash: '3 2', dotShare: 1 / 110, dotAlpha: 0.7 },
  dot: { stroke: 2, share: 1 / 150 },
  center: { stroke: 2, share: 1 / 90 },
  /** The excluded hatch: its pitch in the view, the stripe's part of it, the ground's alpha. */
  hatch: { pitchShare: 1 / 70, stripe: 1 / 3, groundAlpha: 0.1 },
  label: { fontSize: 12, lineHeight: 1.1, maxShare: 0.45, halo: 3, gap: 4 },
  pin: { width: 44, height: 48, markWidth: 32, markHeight: 42, stroke: 2, hole: 5, chipLeft: 0.88, chipFontSize: 12, ring: 2 },
  scale: { inset: 10, fontSize: 12, bar: 4, border: 1.5 },
  legend: { swatch: 14, stripe: 2, stripePitch: 5, dot: 10 },
  row: { detailFontSize: 11, detailOpacity: 0.75, ring: 2 },
} as const;

/** The pin's drop, on a `0 0 32 42` box with its tip at the bottom centre, and its hole. */
export const PIN_VIEW_BOX = '0 0 32 42';
export const PIN_PATH = 'M16 41C16 41 3 25 3 15.5A13 13 0 1 1 29 15.5C29 25 16 41 16 41Z';
export const PIN_HOLE = { cx: 16, cy: 15.5 } as const;

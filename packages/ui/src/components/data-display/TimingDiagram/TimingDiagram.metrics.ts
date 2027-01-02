/**
 * THE TIMING DIAGRAM'S NUMBERS, in px; the web reads them through `rem`.
 * A `Units` number is a count of the theme's spacing steps.
 */
export const TIMING_DIAGRAM_METRICS = {
  frame: { paddingUnits: 3, paperAlpha: 0.9, paperEndAlpha: 0.8, borderAlpha: 0.18, radiusFactor: 2 },
  /** The hairline over the axis, the legend and the total. */
  rule: { alpha: 0.2 },
  waterfall: {
    /** The plot's height unless the caller says otherwise, and what the axis adds under it. */
    plotHeight: 40,
    axisRoom: 40,
    barHeight: 32,
    /** How far each bar sits below the one before. */
    step: 8,
    fontSize: 12,
    axisFontSize: 11.2,
    shadow: { offsetY: 2, blurRadius: 8, alpha: 0.3 },
    /** How much of its colour a bar keeps at its far end, on the web. */
    fade: 0.8,
    slide: { fromX: -20, durationMs: 500 },
  },
  stacked: { barHeight: 40, fade: 0.85, fontSize: 11.2, growMs: 800 },
  horizontal: {
    barHeight: 24,
    fade: 0.7,
    fontSize: 13.6,
    labelMinWidth: 80,
    valueMinWidth: 60,
    shadow: { offsetY: 2, blurRadius: 6, alpha: 0.25 },
    sheen: { alpha: 0.3, durationMs: 2000 },
  },
  /** Native alone: the least a bar is painted, and the least a finger can press. */
  leastBarWidth: 4,
  touchTarget: 44,
  /** Native alone: the smallest a bar's own time is written before it is left to the press. */
  leastTimeSize: 10,
  /** Native alone: MUI's tooltip as a finger gets it, and how long it stays after the press. */
  tip: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    fontSize: 14,
    lineHeight: 16,
    maxWidth: 300,
    distance: 24,
    staysMs: 1500,
  },
  legend: { swatch: 12, swatchRadius: 2, fontSize: 12.8 },
} as const;

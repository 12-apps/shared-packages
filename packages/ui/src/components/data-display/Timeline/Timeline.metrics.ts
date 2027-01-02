/**
 * THE TIMELINE'S NUMBERS, in px; the web reads them through `rem`.
 * A `Units` number is a count of the theme's spacing steps.
 */
export const TIMELINE_METRICS = {
  gapUnits: 2,
  /** The least an entry is wide when they stand side by side. */
  itemMinWidth: 280,
  /** Each entry waits `staggerMs` more than the one before, up to `maxDelayMs`, so the last one is in place within a second. */
  slide: { fromX: -20, durationMs: 500, staggerMs: 100, maxDelayMs: 400 },
  dot: { size: 40, endAlpha: 0.8, borderWidth: 2, iconSize: 19.2, plainIconSize: 12.8, shadow: { offsetY: 4, blurRadius: 12, alpha: 0.3 } },
  pulse: { scale: 1.1, opacity: 0.8, durationMs: 2000 },
  /** `inset` centres the line on the dot; `length` is the horizontal line's. */
  connector: { thickness: 2, inset: 19, length: 240, endAlpha: 0.3 },
  card: { paperAlpha: 0.9, paperEndAlpha: 0.8, borderAlpha: 0.18, compactPaddingUnits: 1.5, liftY: -2 },
  timestamp: { fontSize: 12, letterSpacing: 0.5 },
  chip: { minHeight: 24, paddingVertical: 2, fontSize: 12, fillAlpha: 0.08, borderAlpha: 0.2 },
  /** The web's own scrollbar, under entries side by side. */
  scrollbar: { track: 0.1, thumb: 0.3, thumbHeld: 0.5 },
  turnMs: 300,
  /** Native alone: what MUI draws for the web's `CardContent`, `IconButton`, `Chip` and `Button`. */
  mui: {
    cardPadding: 16,
    cardPaddingBottom: 24,
    /** The toggle as drawn, and the least a finger can press. */
    toggle: 34,
    toggleIcon: 24,
    touchTarget: 44,
    chip: { radius: 16, paddingHorizontal: 8 },
    button: { fontSize: 13, lineHeight: 22.75, tracking: 0.02857, minWidth: 64, paddingVertical: 4, paddingHorizontal: 10 },
  },
} as const;

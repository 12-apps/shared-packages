/**
 * THE TOUR'S NUMBERS, in px (design px: the web reads them through
 * `rem`/`remPx`, so a density mode scales them) and ms. Both renderers read
 * them here.
 */
export const TUTORIAL_METRICS = {
  /** The card's clearance from the target and from the viewport's edges. */
  edge: 16,
  /** The card's widest, on a screen wider than this plus twice `edge`. */
  cardMaxWidth: 360,
  controlMin: 40,
  /** The ring's clearance around the target when the step names none. */
  spotlightPadding: 8,
  ringRadius: 8,
  ringBorder: 2,
  /** How much of the white the ring's border carries. */
  ringSheen: 0.5,
  /** The ring's pulse: how far it reaches, how long a beat lasts, when it is gone, how strong it starts. */
  pulse: { spread: 20, durationMs: 2000, fadeAt: 0.7, opacity: 0.7 },
  /** The card's float: how far up it goes and how long the round trip takes. */
  float: { lift: -10, durationMs: 3000 },
  /** How long the card takes to fade in. */
  fadeMs: 300,
  /** The dimming over the page. */
  scrim: 0.7,
  /** The arrow's square side, and how far out of the card's edge it sits. */
  arrow: 12,
  arrowOut: 7,
  progressHeight: 4,
  dot: 8,
  activeDotScale: 1.5,
  /**
   * The room kept round the scrolling body's content, inside its clip and
   * given back outside it: a control's focus ring (2px out, 2px wide) and the
   * current dot's scale both overflow their own box, and the clip would cut them.
   */
  bodyBleed: 4,
  /** The zIndex the overlay, its card and its progress bar sit at, above the theme's modal. */
  zAbove: { overlay: 100, card: 101, progress: 102 },
} as const;

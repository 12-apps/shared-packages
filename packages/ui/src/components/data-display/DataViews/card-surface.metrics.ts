/**
 * THE NUMBERS BOTH CARD RENDERERS DRAW WITH, in px, ratios, alphas and ms.
 *
 * The web turns the lengths into rem (`sxRem`, `rem`) and the durations into
 * CSS; native uses them as dp and `Animated` timings. See `card-surface.ts`
 * for why each value is what it is.
 */
export const CARD_SURFACE = {
  /** One corner for the tile and the row. */
  radius: 3,
  /** The attention / new accent bar on the leading edge. */
  accentBarWidth: 3,
  /** The attention ring's stroke. */
  ringWidth: 2,
  /** The attention ring: how far it grows, how long a beat is, and how many beats before it settles. */
  ringScale: 1.04,
  ringOpacity: 0.9,
  ringFadeAt: 0.7,
  ringDurationMs: 1600,
  ringBeats: 6,
  /** The `new` fade-in. */
  arrivalMs: 240,
  /** The selected ring's inset stroke. */
  selectedRingWidth: 1,
  /** A voided record is still read; an inert one recedes further. */
  cancelledOpacity: 0.65,
  disabledOpacity: 0.45,
  /** The glass pane's fill over `background.paper`. */
  glassFill: 0.55,
} as const;

/**
 * THE TILE'S LAYOUT, in MUI spacing units (8px each at the default unit) and
 * px, shared by `base-card.tsx` and `base-card.native.tsx`.
 */
export const BASE_CARD = {
  /** The tile's padding, in spacing units. */
  pad: 1.5,
  /** The corner overlays' inset from the tile's edge, in px. */
  overlayInset: 4,
  /** The gap between the stacked slots, as a fraction of the padding. */
  slotGapFactor: 0.5,
  /** The body's own gap between its children, in spacing units. */
  bodyGap: 0.75,
  /** The media corner, in px (MUI's `borderRadius: 1` at the default shape). */
  mediaRadius: 4,
  /** The title's size and line height. */
  titleSize: 15.2,
  titleLineHeight: 1.15,
  /**
   * How far the first block in flow must start below the tile's top edge to
   * clear the absolute overlays, in spacing units: their 4px inset plus the
   * checkbox's 38px hit area (20px glyph in MUI's 9px padding), the taller of
   * the two corners — 42px at 8px a unit.
   */
  overlayBandUnits: 42 / 8,
} as const;

/**
 * THE LIST ROW'S RAILS, in MUI spacing units, shared by `list-card-rails.core.ts`
 * (web grid and native tracks).
 */
export const LIST_CARD = {
  /** The gap between rails, in spacing units. */
  railGap: 3,
} as const;

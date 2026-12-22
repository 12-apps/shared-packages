/**
 * THE NUMBERS BOTH `PickerSheet` RENDERERS DRAW WITH.
 *
 * Imports nothing: the web's `PickerSheet.styles.ts` turns these px into `rem`
 * through the theme's type scale, and the native renderer scales them by the
 * theme's density. Colours are not here; each renderer takes them from its theme.
 */

/** The prototype's measurements, verbatim, in the design's px. */
export const METRICS = {
  dialogWidthPx: 520,
  dialogMaxHeightPx: 780,
  dialogRadiusPx: 14,
  /** The gap a centred dialog keeps from the viewport edge. */
  dialogMarginPx: 32,
  sheetRadiusPx: 16,
  headGapPx: 10,
  headPaddingYPx: 14,
  headPaddingXPx: 16,
  closeButtonPx: 36,
  controlRadiusPx: 8,
  bodyPaddingPx: 16,
  bodyGapPx: 12,
  listMaxHeightPx: 380,
  listGapPx: 2,
  rowPaddingPx: 10,
  rowGapPx: 10,
  rowMinHeightPx: 44,
  /** Left padding per level of `indent` (`.pitem.ind{padding-left:28px}` at depth 1). */
  rowIndentStepPx: 28,
  checkGlyphPx: 16,
  closeGlyphPx: 18,
  searchGlyphPx: 16,
  /** The magnifier's inset from the field's inner edge, and the gap before the text. */
  searchGlyphInsetPx: 10,
  searchGlyphGapPx: 6,
  searchPaddingRightPx: 10,
  /** The ring around the focused search field. */
  focusRingPx: 3,
  emptyPaddingPx: 10,
  /** The prototype's body line-height; the sheet sets it rather than inheriting a host's. */
  lineHeight: 1.4,
} as const;

/** The type sizes, in the design's px. */
export const FONT_PX = { kicker: 11.5, title: 14, search: 14, label: 14, small: 12 } as const;

/** How much of the window's height the bottom sheet may take. */
export const SHEET_MAX_HEIGHT = '88%';

/** The panel's shadow: `0 16px 48px` of the panel ink. */
export const PANEL_SHADOW = { offsetYPx: 16, blurPx: 48, alpha: 0.28 } as const;

/** How strongly each tint is laid: the first two over the hairline, the rest over the accent. */
export const TINT_ALPHA = {
  headRule: 0.66,
  hoverWash: 0.5,
  selectedRow: 0.1,
  cursorRing: 0.3,
  focusRing: 0.15,
} as const;

/** Left padding in px for a row at `depth`: the row's own at 0, one step per level below it. */
export const rowIndentPx = (depth: number): number =>
  depth > 0 ? METRICS.rowIndentStepPx * depth : METRICS.rowPaddingPx;

/**
 * THE NUMBERS BOTH `CategorySelect` RENDERERS DRAW WITH.
 *
 * Imports nothing: the web's `CategorySelect.styles.ts` turns these px into
 * `rem` through the theme's type scale, and a native renderer reads them as
 * they are. Colours are not here; each renderer takes them from its theme.
 */

/**
 * The prototype's METRICS, verbatim, in the design's px.
 *
 * Intentionally not derived from the spacing unit: the design is specified on a
 * half-pixel type scale that an 8px grid cannot express. The trigger's corner
 * and height are not here: it is a field, so it takes the theme's field radius
 * and field height and lines up with the inputs beside it. `sheetBreakpoint` is
 * a media-query width, never scaled.
 */
export const METRICS = {
  panelWidthPx: 340,
  panelRadiusPx: 14,
  listMaxHeightPx: 290,
  sheetListMaxHeightPx: 340,
  rowHeightPx: 36,
  sheetRowHeightPx: 42,
  rowRadiusPx: 8,
  boxSizePx: 18,
  chevronButtonPx: 22,
  /** Extra left padding per level of nesting. */
  rowIndentStepPx: 14,
  footerButtonPx: 32,
  sheetFooterButtonPx: 38,
  /** Below this width the panel becomes a bottom sheet. */
  sheetBreakpoint: 480,
} as const;

/** How strongly the palette's primary tints each surface that wears it. */
export const ACCENT_ALPHA = {
  soft: 0.08,
  edge: 0.28,
  /** The halo around the open trigger. */
  ring: 0.15,
  focusRing: 0.18,
  pinnedTray: 0.03,
  chipRemoveHover: 0.16,
  activeRow: 0.08,
  activeRowEdge: 0.3,
} as const;

/** The closed control. */
export const TRIGGER = {
  gap: 8,
  paddingStart: 12,
  paddingEnd: 10,
  fontSize: 13,
  ringWidth: 3,
  disabledOpacity: 0.5,
} as const;

/** The count pill inside the trigger. */
export const TRIGGER_COUNT = {
  fontSize: 11,
  fontWeight: 600,
  lineHeight: 1,
  radius: 999,
  paddingY: 3,
  paddingX: 6,
  minWidth: 18,
} as const;

/**
 * The trigger's inline clear button. Its resting fade keeps the × at 3:1 or more on the selected
 * trigger's tinted ground in both modes; at 0.6 the light × read 2.8:1 (FUT-9251).
 */
export const TRIGGER_CLEAR = {
  size: 20,
  radius: 5,
  opacity: 0.8,
  hoverInkAlpha: 0.08,
} as const;

export const TRIGGER_CHEVRON = {
  size: 14,
  opacity: 0.55,
  openRotateDeg: 180,
} as const;

/** The panel's shadow: two layers of the theme's shadow ink. */
export const PANEL_SHADOW = {
  near: { x: 0, y: 1, blur: 2, alpha: 0.05 },
  far: { x: 0, y: 18, blur: 40, spread: -12, alpha: 0.28 },
} as const;

/** The bottom sheet's corners and drag handle. */
export const SHEET = {
  radius: 18,
  paddingTop: 4,
  handleTop: 7,
  handleWidth: 36,
  handleHeight: 4,
  handleRadius: 2,
} as const;

/** The block holding the search field and the quick actions. */
export const PANEL_HEAD = {
  paddingTop: 10,
  sheetPaddingTop: 18,
  paddingX: 10,
  paddingBottom: 8,
} as const;

/** The tray of already-selected categories, and its heading. */
export const PINNED = {
  paddingY: 9,
  paddingX: 10,
  labelFontSize: 10,
  labelFontWeight: 600,
  labelLineHeight: 1,
  labelLetterSpacingEm: 0.08,
  labelMarginBottom: 7,
  chipGap: 5,
  chipsMaxHeight: 74,
} as const;

/** A selected-category chip and its remove button. */
export const CHIP = {
  gap: 5,
  fontSize: 12,
  radius: 7,
  paddingY: 3,
  paddingEnd: 4,
  paddingStart: 8,
  removeSize: 16,
  removeRadius: 4,
  removeOpacity: 0.65,
  removeFontSize: 13,
  removeLineHeight: 1,
} as const;

export const LIST = {
  paddingTop: 6,
  paddingX: 6,
  paddingBottom: 8,
  scrollPaddingY: 8,
} as const;

/** One row of the tree: its box, its label and its count. */
export const ROW = {
  gap: 8,
  paddingX: 8,
  activeEdgeWidth: 1,
  focusOutlineWidth: 2,
  focusOutlineOffset: 1,
  nameFontSize: 13.5,
  categoryFontWeight: 600,
  nameFontWeight: 450,
  metaFontSize: 11,
  metaLineHeight: 1,
  metaFontWeight: 500,
  selectedMetaFontWeight: 600,
} as const;

/** The query hit inside a row label. */
export const MARK = {
  radius: 2,
  paddingX: 1,
} as const;

export const CHEVRON = {
  radius: 6,
  iconSize: 12,
  openRotateDeg: 90,
} as const;

/** The tri-state checkbox, its partial bar and the single-choice radio. */
export const CHECK_MARK = {
  borderWidth: 1.5,
  radius: 5,
  iconSize: 12,
  barWidth: 9,
  barHeight: 2,
  barRadius: 1,
  radioOnBorderWidth: 5.5,
} as const;

export const SECTION_HEAD = {
  fontSize: 10,
  fontWeight: 600,
  lineHeight: 1,
  letterSpacingEm: 0.08,
  paddingTop: 9,
  paddingX: 8,
  paddingBottom: 6,
} as const;

export const FOOTER = {
  gap: 8,
  paddingY: 9,
  paddingX: 10,
} as const;

/** The nothing-found and nothing-yet blocks. */
export const EMPTY = {
  paddingY: 26,
  paddingX: 18,
  titleFontSize: 13.5,
  titleMarginBottom: 4,
  bodyFontSize: 12.5,
  bodyLineHeight: 1.5,
  bodyMarginBottom: 12,
} as const;

export const SKELETON = {
  marginY: 4,
  marginX: 6,
} as const;

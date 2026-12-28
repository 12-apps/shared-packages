import type { SizeValue } from '../../../tokens/vocabulary';

/** The numbers both `Sheet` renderers draw from, in px, `vw` and `theme.spacing` units. */

/** A side sheet's width per `size`: a floor in px, and the share of the window the larger ones grow to. */
export const SHEET_SIDE_WIDTH: Record<SizeValue, { floor: number; vw?: number }> = {
  xs: { floor: 240 },
  sm: { floor: 320 },
  md: { floor: 400 },
  lg: { floor: 560, vw: 32 },
  xl: { floor: 720, vw: 40 },
};

/** No side sheet is wider than this share of the window, so the page stays in sight beside it. */
export const SHEET_SIDE_MAX_VW = 92;

/** A bottom or top sheet's tallest height per `size`: a ceiling, never a height. */
export const SHEET_MAX_HEIGHT: Record<SizeValue, number> = {
  xs: 200,
  sm: 300,
  md: 400,
  lg: 500,
  xl: 600,
};

/** How wide a bottom or top sheet grows without `fullHeight`: Material's ceiling above a handset. */
export const SHEET_MAX_WIDTH = 640;

/** The corners away from the edge the sheet stands on. */
export const SHEET_RADIUS_UNITS = 2;

export const SHEET_HANDLE = { width: 32, height: 4, alpha: 0.3, marginBottomUnits: 1 } as const;

export const SHEET_HEADER = {
  paddingUnits: 2,
  /** Below the title when the handle stands above it. */
  paddingBottomWithHandleUnits: 1,
  titleWeight: '600',
  descriptionMarginTopUnits: 0.5,
  /** The close button's 8 px of padding hang outside the header's, so the glyph lines up with the text. */
  closeOffsetUnits: 1,
} as const;

/** The rule over the footer is 2 px: the web draws a `Divider` and the footer's own border. */
export const SHEET_FOOTER = { paddingUnits: 2, ruleWidth: 2 } as const;

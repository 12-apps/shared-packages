import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { fieldBorder, fieldHeight } from '../../../tokens/field-height';
import { fieldRadiusPx } from '../../../tokens/field-radius';
import { glassOf } from '../../../tokens/glass';
import { fieldWell } from '../../../tokens/ink';
import { uiInk } from '../../../tokens/ui-ink';
import { rem, rems } from '../../../tokens/relative';
import { roleBannerWash, roleHalo, roleMark, roleSelectedMark, roleSelectedWord } from '../../../tokens/role-paint';
import { surfaces } from '../../../tokens/surfaces';
import { FONT_PX, METRICS, PANEL_SHADOW, SHEET_MAX_HEIGHT, TINT_ALPHA, rowIndentPx } from './PickerSheet.metrics';
import { faded } from './PickerSheet.tint';

/*
 * Each px of `PickerSheet.metrics` is drawn through `rem()` where it is read, so
 * the sheet follows a density mode the way every other surface in the package
 * does. Colours come from the palette (a white-labelled tenant and dark mode
 * carry through).
 */

/**
 * A quiet control's hover: the hairline at half strength, a green-grey step
 * (#E9EDE7 on one adopter's raised surface) rather than MUI's black wash.
 */
const hoverWash = (theme: Theme): string => faded(theme.palette.divider, TINT_ALPHA.hoverWash);

/** The panel's shadow: `0 16px 48px` of ink at 0.28. */
const panelShadow = (theme: Theme): string =>
  `${rems(theme, 0, PANEL_SHADOW.offsetYPx, PANEL_SHADOW.blurPx)} ${glassOf({ color: uiInk(theme).panelShadowInk, share: PANEL_SHADOW.alpha })}`;

/** The centred dialog's paper, on a pointer. */
export const dialogPaperSx = (theme: Theme): CSSObject => ({
  width: rem(theme, METRICS.dialogWidthPx),
  maxWidth: `calc(100% - ${rem(theme, METRICS.dialogMarginPx)})`,
  maxHeight: `min(${rem(theme, METRICS.dialogMaxHeightPx)}, calc(100% - ${rem(theme, METRICS.dialogMarginPx * 2)}))`,
  margin: 0,
  borderRadius: rem(theme, METRICS.dialogRadiusPx),
  boxShadow: panelShadow(theme),
  // The raised step (`uiSurfaces.raised`): a sheet is nearer than the page.
  background: surfaces(theme).raised,
  backgroundImage: 'none',
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
});

/** The bottom sheet's paper, on a phone: full width, no grab handle. */
export const sheetPaperSx = (theme: Theme): CSSObject => ({
  width: '100%',
  maxHeight: SHEET_MAX_HEIGHT,
  borderRadius: rems(theme, METRICS.sheetRadiusPx, METRICS.sheetRadiusPx, 0, 0),
  boxShadow: panelShadow(theme),
  // The raised step (`uiSurfaces.raised`): a sheet is nearer than the page.
  background: surfaces(theme).raised,
  backgroundImage: 'none',
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
});

/** `.sh` — kicker and title on the left, the close button on the right. */
export const headSx = (theme: Theme): CSSObject => ({
  display: 'flex',
  alignItems: 'center',
  gap: rem(theme, METRICS.headGapPx),
  padding: rems(theme, METRICS.headPaddingYPx, METRICS.headPaddingXPx),
  // A shade under the controls' own border: the rule separates, it does not frame.
  borderBottom: `1px solid ${faded(theme.palette.divider, TINT_ALPHA.headRule)}`,
  flex: '0 0 auto',
});

export const kickerSx = (theme: Theme): CSSObject => ({
  fontSize: rem(theme, FONT_PX.kicker),
  color: theme.palette.text.secondary,
  lineHeight: METRICS.lineHeight,
});

export const titleSx = (theme: Theme): CSSObject => ({
  margin: 0,
  fontSize: rem(theme, FONT_PX.title),
  fontWeight: 700,
  lineHeight: METRICS.lineHeight,
  color: theme.palette.text.primary,
});

export const closeButtonSx = (theme: Theme): CSSObject => ({
  flex: '0 0 auto',
  width: rem(theme, METRICS.closeButtonPx),
  height: rem(theme, METRICS.closeButtonPx),
  display: 'grid',
  placeItems: 'center',
  padding: 0,
  border: `1px solid ${theme.palette.divider}`,
  borderRadius: rem(theme, METRICS.controlRadiusPx),
  background: 'transparent',
  color: theme.palette.text.primary,
  cursor: 'pointer',
  '& svg': { width: rem(theme, METRICS.closeGlyphPx), height: rem(theme, METRICS.closeGlyphPx) },
  '&:hover': { background: hoverWash(theme) },
  // The browser's own ring, as on every control the design draws.
  '&:focus-visible': { outlineStyle: 'auto', outlineWidth: '1px' },
});

/** `.sb` — the scrolling body: search, list, foot. */
export const bodySx = (theme: Theme): CSSObject => ({
  display: 'flex',
  flexDirection: 'column',
  gap: rem(theme, METRICS.bodyGapPx),
  padding: rem(theme, METRICS.bodyPaddingPx),
  overflow: 'auto',
  minHeight: 0,
  flex: '1 1 auto',
});

/**
 * The search field: the library's field height, border and corner, with a
 * leading magnifier. White on the light sheet, so the field reads as a field
 * against the paper behind it.
 */
export const searchFieldSx = (theme: Theme): CSSObject => ({
  position: 'relative',
  display: 'flex',
  alignItems: 'center',
  flex: '0 0 auto',
  '& > svg': {
    position: 'absolute',
    // + 1 for the input's own border, which the glyph sits inside of.
    left: rem(theme, METRICS.searchGlyphInsetPx + 1),
    width: rem(theme, METRICS.searchGlyphPx),
    height: rem(theme, METRICS.searchGlyphPx),
    color: theme.palette.text.secondary,
    pointerEvents: 'none',
    zIndex: 1,
  },
  '& input': {
    width: '100%',
    height: fieldHeight(theme),
    boxSizing: 'border-box',
    padding: rems(
      theme,
      0,
      METRICS.searchPaddingRightPx,
      0,
      METRICS.searchGlyphInsetPx + METRICS.searchGlyphPx + METRICS.searchGlyphGapPx,
    ),
    fontSize: rem(theme, FONT_PX.search),
    border: fieldBorder(theme),
    borderRadius: fieldRadiusPx(theme),
    background: fieldWell(theme),
    color: theme.palette.text.primary,
    '&:focus': {
      outline: 'none',
      borderColor: roleMark(theme, theme.palette.primary),
      boxShadow: `0 0 0 ${rem(theme, METRICS.focusRingPx)} ${roleHalo(theme.palette.primary, TINT_ALPHA.focusRing)}`,
    },
  },
});

/** The list: a column, scrolling on its own past 380px. */
export const listSx = (theme: Theme): CSSObject => ({
  display: 'flex',
  flexDirection: 'column',
  gap: rem(theme, METRICS.listGapPx),
  maxHeight: rem(theme, METRICS.listMaxHeightPx),
  overflow: 'auto',
  overscrollBehavior: 'contain',
  margin: 0,
  padding: 0,
  listStyle: 'none',
  flex: '0 1 auto',
});

/** Left padding for a row at `depth` — the row's own 10px at depth 0, 28px per level below it. */
export const rowPaddingLeft = (theme: Theme, depth: number): string =>
  rem(theme, rowIndentPx(depth));

/** Background of a row: selected wins over the keyboard cursor, which wins over rest. */
function rowBackground(theme: Theme, selected: boolean, active: boolean): string {
  if (selected) return roleBannerWash(theme.palette.primary, TINT_ALPHA.selectedRow);
  return active ? hoverWash(theme) : 'transparent';
}

/** `.pitem` — a row. `active` is the keyboard cursor, drawn as a ring so it reads apart from `selected`. */
export const rowSx = (theme: Theme, selected: boolean, active: boolean): CSSObject => ({
  display: 'flex',
  alignItems: 'center',
  gap: rem(theme, METRICS.rowGapPx),
  padding: rem(theme, METRICS.rowPaddingPx),
  minHeight: rem(theme, METRICS.rowMinHeightPx),
  // The list is a capped flex column: without this a row with a meta line
  // shrinks to the 44px floor and the two lines overprint.
  flexShrink: 0,
  boxSizing: 'border-box',
  borderRadius: rem(theme, METRICS.controlRadiusPx),
  textAlign: 'left',
  cursor: 'pointer',
  userSelect: 'none',
  color: theme.palette.text.primary,
  background: rowBackground(theme, selected, active),
  boxShadow: active ? `inset 0 0 0 ${rem(theme, 1)} ${roleSelectedMark(theme, theme.palette.primary)}` : 'none',
  '&:hover': { background: selected ? roleBannerWash(theme.palette.primary, TINT_ALPHA.selectedRow) : hoverWash(theme) },
});

export const rowTextSx: CSSObject = { flex: '1 1 auto', minWidth: 0 };

export const rowLabelSx = (theme: Theme): CSSObject => ({
  display: 'block',
  fontSize: rem(theme, FONT_PX.label),
  lineHeight: METRICS.lineHeight,
});

export const rowMetaSx = (theme: Theme): CSSObject => ({
  display: 'block',
  fontSize: rem(theme, FONT_PX.small),
  lineHeight: METRICS.lineHeight,
  color: theme.palette.text.secondary,
});

export const checkSx = (theme: Theme): CSSObject => ({
  flex: '0 0 auto',
  display: 'grid',
  color: roleSelectedMark(theme, theme.palette.primary),
  '& svg': { width: rem(theme, METRICS.checkGlyphPx), height: rem(theme, METRICS.checkGlyphPx) },
});

/** The create row's text: the accent, at 600. */
export const createLabelSx = (theme: Theme): CSSObject => ({
  ...rowLabelSx(theme),
  color: roleSelectedWord(theme.palette.primary),
  fontWeight: 600,
});

export const emptySx = (theme: Theme): CSSObject => ({
  fontSize: rem(theme, FONT_PX.small),
  lineHeight: METRICS.lineHeight,
  color: theme.palette.text.secondary,
  padding: rem(theme, METRICS.emptyPaddingPx),
});

export const footSx = (theme: Theme): CSSObject => ({
  margin: 0,
  fontSize: rem(theme, FONT_PX.small),
  lineHeight: METRICS.lineHeight,
  color: theme.palette.text.secondary,
});

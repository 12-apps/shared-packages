import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { fieldEdge } from '../../../tokens/field-edge';
import { fieldRadiusPx } from '../../../tokens/field-radius';
import { fieldHeight } from '../../../tokens/field-height';
import { glassOf } from '../../../tokens/glass';
import { uiInk } from '../../../tokens/ink';
import { rem, rems } from '../../../tokens/relative';
import { roleBannerLine, roleBannerWash, roleHalo, roleMark, roleSelectedMark, roleSelectedWord, roleWordOver } from '../../../tokens/role-paint';
import {
  ACCENT_ALPHA,
  CHECK_MARK,
  CHEVRON,
  CHIP,
  EMPTY,
  FOOTER,
  LIST,
  MARK,
  METRICS,
  PANEL_HEAD,
  PANEL_SHADOW,
  PINNED,
  ROW,
  SECTION_HEAD,
  SHEET,
  SKELETON,
  TRIGGER,
  TRIGGER_CHEVRON,
  TRIGGER_CLEAR,
  TRIGGER_COUNT,
} from './CategorySelect.metrics';
import { accentInk, accentWash } from './accent-ink';
import { ownPaper } from '../../../tokens/own-paper';

// Sizes are the design's px (`./CategorySelect.metrics`) through `rem()`; colours are the theme's.

/** Accent family, derived so a white-labelled palette carries through. */
const accent = (theme: Theme) => ({
  mark: roleMark(theme, theme.palette.primary),
  ink: accentInk(theme),
  soft: accentWash(theme),
  edge: roleBannerLine(theme.palette.primary, ACCENT_ALPHA.edge),
  ring: roleHalo(theme.palette.primary, ACCENT_ALPHA.ring),
});

/** The closed control. `selected` swaps it to the accent-tinted "has filter" skin. */
export const triggerSx = (theme: Theme, selected: boolean, open: boolean): CSSObject => {
  const brand = accent(theme);
  return {
    display: 'flex',
    alignItems: 'center',
    gap: rem(theme, TRIGGER.gap),
    height: fieldHeight(theme),
    padding: rems(theme, 0, TRIGGER.paddingEnd, 0, TRIGGER.paddingStart),
    borderRadius: fieldRadiusPx(theme),
    border: `1px solid ${open || selected ? brand.mark : fieldEdge(theme)}`,
    background: selected ? brand.soft : theme.palette.background.paper,
    color: selected ? brand.ink : theme.palette.text.primary,
    font: 'inherit',
    fontSize: rem(theme, TRIGGER.fontSize),
    cursor: 'pointer',
    maxWidth: '100%',
    transition: 'border-color .12s, box-shadow .12s',
    boxShadow: open ? `0 0 0 ${rem(theme, TRIGGER.ringWidth)} ${brand.ring}` : 'none',
    '&:hover': { borderColor: open || selected ? brand.mark : theme.palette.text.disabled },
    '&:focus-visible': {
      outline: 'none',
      borderColor: brand.mark,
      boxShadow: `0 0 0 ${rem(theme, TRIGGER.ringWidth)} ${roleHalo(theme.palette.primary, ACCENT_ALPHA.focusRing)}`,
    },
    '&:disabled': { opacity: TRIGGER.disabledOpacity, cursor: 'default', '& > svg': { opacity: TRIGGER_CHEVRON.disabledOpacity } },
  };
};

/** The count pill inside the trigger. */
export const triggerCountSx = (theme: Theme): CSSObject => ({
  fontWeight: TRIGGER_COUNT.fontWeight,
  fontSize: rem(theme, TRIGGER_COUNT.fontSize),
  lineHeight: TRIGGER_COUNT.lineHeight,
  background: theme.palette.primary.main,
  color: theme.palette.primary.contrastText,
  borderRadius: rem(theme, TRIGGER_COUNT.radius),
  padding: rems(theme, TRIGGER_COUNT.paddingY, TRIGGER_COUNT.paddingX),
  minWidth: rem(theme, TRIGGER_COUNT.minWidth),
  textAlign: 'center',
});

/** The trigger's inline clear (×) and the chevron. */
export const triggerClearSx = (theme: Theme): CSSObject => ({
  width: rem(theme, TRIGGER_CLEAR.size),
  height: rem(theme, TRIGGER_CLEAR.size),
  flex: '0 0 auto',
  border: 0,
  background: 'transparent',
  borderRadius: rem(theme, TRIGGER_CLEAR.radius),
  display: 'grid',
  placeItems: 'center',
  cursor: 'pointer',
  color: 'inherit',
  padding: 0,
  '&:hover': { background: theme.palette.action.hover },
});

export const triggerChevronSx = (theme: Theme, open: boolean): CSSObject => ({
  width: rem(theme, TRIGGER_CHEVRON.size),
  height: rem(theme, TRIGGER_CHEVRON.size),
  flex: '0 0 auto',
  transition: 'transform .15s',
  transform: open ? `rotate(${TRIGGER_CHEVRON.openRotateDeg}deg)` : 'none',
});

/** One layer of the panel's shadow per entry of {@link PANEL_SHADOW}. */
const panelShadow = (theme: Theme): string => {
  const { near, far } = PANEL_SHADOW;
  const ink = uiInk(theme).panelShadowInk;
  return [
    `${rems(theme, near.x, near.y, near.blur)} ${glassOf({ color: ink, share: near.alpha })}`,
    `${rems(theme, far.x, far.y, far.blur, far.spread)} ${glassOf({ color: ink, share: far.alpha })}`,
  ].join(', ');
};

/** The floating panel. */
export const panelSx = (theme: Theme): CSSObject => ({
  width: rem(theme, METRICS.panelWidthPx),
  maxWidth: '100%',
  ...ownPaper(theme),
  border: `1px solid ${theme.palette.divider}`,
  borderRadius: rem(theme, METRICS.panelRadiusPx),
  boxShadow: panelShadow(theme),
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
});

/** Bottom-sheet skin, applied under {@link METRICS.sheetBreakpoint}. */
export const sheetSx = (theme: Theme): CSSObject => ({
  width: '100%',
  maxWidth: 'none',
  borderRadius: rems(theme, SHEET.radius, SHEET.radius, 0, 0),
  borderBottom: 0,
  position: 'relative',
  paddingTop: rem(theme, SHEET.paddingTop),
  '&::before': {
    content: '""',
    position: 'absolute',
    top: rem(theme, SHEET.handleTop),
    left: '50%',
    transform: 'translateX(-50%)',
    width: rem(theme, SHEET.handleWidth),
    height: rem(theme, SHEET.handleHeight),
    borderRadius: rem(theme, SHEET.handleRadius),
    background: theme.palette.divider,
  },
});

export const panelHeadSx = (theme: Theme, sheet: boolean): CSSObject => ({
  padding: rems(
    theme,
    sheet ? PANEL_HEAD.sheetPaddingTop : PANEL_HEAD.paddingTop,
    PANEL_HEAD.paddingX,
    PANEL_HEAD.paddingBottom,
  ),
  borderBottom: `1px solid ${theme.palette.divider}`,
});

export const pinnedSx = (theme: Theme): CSSObject => ({
  padding: rems(theme, PINNED.paddingY, PINNED.paddingX),
  borderBottom: `1px solid ${theme.palette.divider}`,
  background: roleBannerWash(theme.palette.primary, ACCENT_ALPHA.pinnedTray),
});

export const pinnedLabelSx = (theme: Theme): CSSObject => ({
  fontWeight: PINNED.labelFontWeight,
  fontSize: rem(theme, PINNED.labelFontSize),
  lineHeight: PINNED.labelLineHeight,
  letterSpacing: `${PINNED.labelLetterSpacingEm}em`,
  textTransform: 'uppercase',
  color: theme.palette.text.secondary,
  marginBottom: rem(theme, PINNED.labelMarginBottom),
});

export const chipWrapSx = (theme: Theme): CSSObject => ({
  display: 'flex',
  flexWrap: 'wrap',
  gap: rem(theme, PINNED.chipGap),
  maxHeight: rem(theme, PINNED.chipsMaxHeight),
  overflow: 'auto',
});

/** A selected-category chip, in the pinned tray and the applied bar alike. */
export const chipSx = (theme: Theme): CSSObject => {
  const brand = accent(theme);
  return {
    display: 'inline-flex',
    alignItems: 'center',
    gap: rem(theme, CHIP.gap),
    fontSize: rem(theme, CHIP.fontSize),
    background: brand.soft,
    color: brand.ink,
    border: `1px solid ${brand.edge}`,
    borderRadius: rem(theme, CHIP.radius),
    padding: rems(theme, CHIP.paddingY, CHIP.paddingEnd, CHIP.paddingY, CHIP.paddingStart),
    '& button': {
      border: 0,
      background: 'transparent',
      color: 'inherit',
      cursor: 'pointer',
      padding: 0,
      width: rem(theme, CHIP.removeSize),
      height: rem(theme, CHIP.removeSize),
      borderRadius: rem(theme, CHIP.removeRadius),
      display: 'grid',
      placeItems: 'center',
      fontSize: rem(theme, CHIP.removeFontSize),
      lineHeight: CHIP.removeLineHeight,
      '&:hover': { background: theme.palette.action.hover },
    },
  };
};

export const listSx = (theme: Theme, sheet: boolean): CSSObject => ({
  overflow: 'auto',
  maxHeight: rem(theme, sheet ? METRICS.sheetListMaxHeightPx : METRICS.listMaxHeightPx),
  padding: rems(theme, LIST.paddingTop, LIST.paddingX, LIST.paddingBottom),
  scrollPadding: rems(theme, LIST.scrollPaddingY, 0),
  overscrollBehavior: 'contain',
});

/** A row. `active` is the KEYBOARD cursor — deliberately distinct from hover. */
export const rowSx = (theme: Theme, active: boolean, sheet: boolean): CSSObject => ({
  display: 'flex',
  alignItems: 'center',
  gap: rem(theme, ROW.gap),
  padding: rems(theme, 0, ROW.paddingX),
  height: rem(theme, sheet ? METRICS.sheetRowHeightPx : METRICS.rowHeightPx),
  borderRadius: rem(theme, METRICS.rowRadiusPx),
  cursor: 'pointer',
  userSelect: 'none',
  position: 'relative',
  width: '100%',
  border: 0,
  textAlign: 'left',
  font: 'inherit',
  background: active ? roleBannerWash(theme.palette.primary, ACCENT_ALPHA.activeRow) : 'transparent',
  boxShadow: active
    ? `inset 0 0 0 ${rem(theme, ROW.activeEdgeWidth)} ${roleSelectedMark(theme, theme.palette.primary)}`
    : 'none',
  '&:hover': {
    background: active
      ? roleBannerWash(theme.palette.primary, ACCENT_ALPHA.activeRow)
      : theme.palette.action.hover,
  },
  '&:focus-visible': {
    outline: `${rem(theme, ROW.focusOutlineWidth)} solid ${roleMark(theme, theme.palette.primary)}`,
    outlineOffset: rem(theme, ROW.focusOutlineOffset),
  },
});

/**
 * How far a row sits in from the panel edge, by depth.
 *
 * One step per level, on top of {@link rowSx}'s own 8px gutter — depth 0 keeps
 * that gutter, and every level below it adds `METRICS.rowIndentStepPx`. Read
 * through the type scale like the rest of this file: the step is the design's
 * own 14px, not a spacing multiple that would round it.
 */
export const rowIndent = (theme: Theme, depth: number): CSSObject =>
  depth === 0 ? {} : { paddingLeft: rem(theme, depth * METRICS.rowIndentStepPx) };

export const rowNameSx = (theme: Theme, isCategory: boolean): CSSObject => ({
  flex: 1,
  minWidth: 0,
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  fontSize: rem(theme, ROW.nameFontSize),
  fontWeight: isCategory ? ROW.categoryFontWeight : ROW.nameFontWeight,
  color: isCategory ? theme.palette.text.primary : theme.palette.text.secondary,
});

export const rowMetaSx = (theme: Theme, selected: boolean): CSSObject => ({
  font: `${ROW.metaFontWeight} ${rem(theme, ROW.metaFontSize)}/${ROW.metaLineHeight} ui-monospace, SFMono-Regular, Menlo, monospace`,
  color: selected ? roleSelectedWord(theme.palette.primary) : theme.palette.text.secondary,
  fontWeight: selected ? ROW.selectedMetaFontWeight : ROW.metaFontWeight,
  flex: '0 0 auto',
});

/** The query hit inside a row label. */
export const markSx = (theme: Theme, top: boolean): CSSObject => ({
  background: uiInk(theme).highlightMark,
  color: roleWordOver(theme, { main: theme.palette.text[top ? 'primary' : 'secondary'] }, uiInk(theme).highlightMark),
  borderRadius: rem(theme, MARK.radius),
  padding: rems(theme, 0, MARK.paddingX),
});

export const chevronButtonSx = (theme: Theme, open: boolean): CSSObject => ({
  width: rem(theme, METRICS.chevronButtonPx),
  height: rem(theme, METRICS.chevronButtonPx),
  flex: '0 0 auto',
  border: 0,
  background: 'transparent',
  borderRadius: rem(theme, CHEVRON.radius),
  display: 'grid',
  placeItems: 'center',
  cursor: 'pointer',
  color: theme.palette.text.secondary,
  padding: 0,
  '&:hover': { background: theme.palette.action.hover, color: theme.palette.text.primary },
  '& svg': {
    width: rem(theme, CHEVRON.iconSize),
    height: rem(theme, CHEVRON.iconSize),
    transition: 'transform .15s',
    transform: open ? `rotate(${CHEVRON.openRotateDeg}deg)` : 'none',
  },
});

/** The tri-state checkbox: unchecked, checked, or the partial bar. */
export const checkboxSx = (theme: Theme, state: 'off' | 'partial' | 'on'): CSSObject => ({
  width: rem(theme, METRICS.boxSizePx),
  height: rem(theme, METRICS.boxSizePx),
  flex: '0 0 auto',
  border: `${rem(theme, CHECK_MARK.borderWidth)} solid ${state === 'off' ? theme.palette.divider : roleMark(theme, theme.palette.primary)}`,
  borderRadius: rem(theme, CHECK_MARK.radius),
  background: state === 'off' ? theme.palette.background.paper : theme.palette.primary.main,
  display: 'grid',
  placeItems: 'center',
  transition: 'background .1s, border-color .1s',
  '& svg': {
    width: rem(theme, CHECK_MARK.iconSize),
    height: rem(theme, CHECK_MARK.iconSize),
    color: state === 'off' ? theme.palette.text.primary : theme.palette.primary.contrastText,
  },
});

/** The partial bar drawn inside a half-selected checkbox. */
export const checkboxBarSx = (theme: Theme): CSSObject => ({
  width: rem(theme, CHECK_MARK.barWidth),
  height: rem(theme, CHECK_MARK.barHeight),
  background: theme.palette.primary.contrastText,
  borderRadius: rem(theme, CHECK_MARK.barRadius),
});

export const radioSx = (theme: Theme, on: boolean): CSSObject => ({
  width: rem(theme, METRICS.boxSizePx),
  height: rem(theme, METRICS.boxSizePx),
  flex: '0 0 auto',
  borderRadius: '50%',
  background: theme.palette.background.paper,
  border: on
    ? `${rem(theme, CHECK_MARK.radioOnBorderWidth)} solid ${roleMark(theme, theme.palette.primary)}`
    : `${rem(theme, CHECK_MARK.borderWidth)} solid ${theme.palette.divider}`,
  boxSizing: 'border-box',
});

export const sectionHeadSx = (theme: Theme): CSSObject => ({
  fontWeight: SECTION_HEAD.fontWeight,
  fontSize: rem(theme, SECTION_HEAD.fontSize),
  lineHeight: SECTION_HEAD.lineHeight,
  letterSpacing: `${SECTION_HEAD.letterSpacingEm}em`,
  textTransform: 'uppercase',
  color: theme.palette.text.secondary,
  padding: rems(theme, SECTION_HEAD.paddingTop, SECTION_HEAD.paddingX, SECTION_HEAD.paddingBottom),
});

export const footerSx = (theme: Theme): CSSObject => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: rem(theme, FOOTER.gap),
  padding: rems(theme, FOOTER.paddingY, FOOTER.paddingX),
  borderTop: `1px solid ${theme.palette.divider}`,
  background: theme.palette.action.hover,
});

export const emptySx = (theme: Theme): CSSObject => ({
  padding: rems(theme, EMPTY.paddingY, EMPTY.paddingX),
  textAlign: 'center',
  color: theme.palette.text.secondary,
  '& strong': {
    display: 'block',
    color: theme.palette.text.primary,
    fontSize: rem(theme, EMPTY.titleFontSize),
    marginBottom: rem(theme, EMPTY.titleMarginBottom),
  },
  '& p': {
    margin: rems(theme, 0, 0, EMPTY.bodyMarginBottom),
    fontSize: rem(theme, EMPTY.bodyFontSize),
    lineHeight: EMPTY.bodyLineHeight,
  },
});

/** Skeleton row used while the catalogue loads. */
export const skeletonSx = (theme: Theme): CSSObject => ({
  height: rem(theme, METRICS.rowHeightPx),
  margin: rems(theme, SKELETON.marginY, SKELETON.marginX),
  borderRadius: rem(theme, METRICS.rowRadiusPx),
});

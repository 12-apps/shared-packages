import { alpha, type CSSObject, type Theme } from '@mui/material/styles/index.js';

import { fieldEdge } from '../../../tokens/field-edge';
import { fieldRadiusPx } from '../../../tokens/field-radius';
import { fieldHeight } from '../../../tokens/field-height';
import { inkOn } from '../../../tokens/hold-contrast';
import { tintOf } from '../../../tokens/hover-fill';
import { absoluteInk, uiInk } from '../../../tokens/ink';
import { rem, rems } from '../../../tokens/relative';
import { inkOnPrimaryWash } from '../../../tokens/wash-ink';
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

// Sizes are the design's px (`./CategorySelect.metrics`) through `rem()`; colours are the theme's.

/** The grounds the trigger's words are read on: its own tint. */
const TRIGGER_WASHES = [[ACCENT_ALPHA.soft]];

/** The lightest and the deepest ground of a chip: its own tint, and the hovered remove button's over the chip's over the tray's. */
const CHIP_WASHES = [
  [ACCENT_ALPHA.soft],
  [ACCENT_ALPHA.pinnedTray, ACCENT_ALPHA.soft, ACCENT_ALPHA.chipRemoveHover],
];

/** Accent family, derived so a white-labelled palette carries through; its ink is held on `washes`. */
const accent = (theme: Theme, washes: readonly (readonly number[])[]) => ({
  main: theme.palette.primary.main,
  ink: inkOnPrimaryWash(theme, theme.palette.primary.dark, washes),
  soft: alpha(tintOf(theme.palette.primary), ACCENT_ALPHA.soft),
  edge: alpha(theme.palette.primary.main, ACCENT_ALPHA.edge),
  ring: alpha(theme.palette.primary.main, ACCENT_ALPHA.ring),
});

/** The closed control. `selected` swaps it to the accent-tinted "has filter" skin. */
export const triggerSx = (theme: Theme, selected: boolean, open: boolean): CSSObject => {
  const brand = accent(theme, TRIGGER_WASHES);
  return {
    display: 'flex',
    alignItems: 'center',
    gap: rem(theme, TRIGGER.gap),
    height: fieldHeight(theme),
    padding: rems(theme, 0, TRIGGER.paddingEnd, 0, TRIGGER.paddingStart),
    borderRadius: fieldRadiusPx(theme),
    border: `1px solid ${open || selected ? brand.edge : fieldEdge(theme)}`,
    background: selected ? brand.soft : theme.palette.background.paper,
    color: selected ? brand.ink : theme.palette.text.primary,
    font: 'inherit',
    fontSize: rem(theme, TRIGGER.fontSize),
    cursor: 'pointer',
    maxWidth: '100%',
    transition: 'border-color .12s, box-shadow .12s',
    boxShadow: open ? `0 0 0 ${rem(theme, TRIGGER.ringWidth)} ${brand.ring}` : 'none',
    '&:hover': { borderColor: open || selected ? brand.edge : theme.palette.text.disabled },
    '&:focus-visible': {
      outline: 'none',
      borderColor: brand.main,
      boxShadow: `0 0 0 ${rem(theme, TRIGGER.ringWidth)} ${alpha(brand.main, ACCENT_ALPHA.focusRing)}`,
    },
    '&:disabled': { opacity: TRIGGER.disabledOpacity, cursor: 'default' },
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
  opacity: TRIGGER_CLEAR.opacity,
  padding: 0,
  '&:hover': { background: alpha(absoluteInk(theme).black, TRIGGER_CLEAR.hoverInkAlpha), opacity: 1 },
});

export const triggerChevronSx = (theme: Theme, open: boolean): CSSObject => ({
  width: rem(theme, TRIGGER_CHEVRON.size),
  height: rem(theme, TRIGGER_CHEVRON.size),
  flex: '0 0 auto',
  opacity: TRIGGER_CHEVRON.opacity,
  transition: 'transform .15s',
  transform: open ? `rotate(${TRIGGER_CHEVRON.openRotateDeg}deg)` : 'none',
});

/** One layer of the panel's shadow per entry of {@link PANEL_SHADOW}. */
const panelShadow = (theme: Theme): string => {
  const { near, far } = PANEL_SHADOW;
  const ink = uiInk(theme).panelShadowInk;
  return [
    `${rems(theme, near.x, near.y, near.blur)} ${alpha(ink, near.alpha)}`,
    `${rems(theme, far.x, far.y, far.blur, far.spread)} ${alpha(ink, far.alpha)}`,
  ].join(', ');
};

/** The floating panel. */
export const panelSx = (theme: Theme): CSSObject => ({
  width: rem(theme, METRICS.panelWidthPx),
  maxWidth: '100%',
  background: theme.palette.background.paper,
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
  background: alpha(tintOf(theme.palette.primary), ACCENT_ALPHA.pinnedTray),
});

/** The muted ink held on the pinned tray, solid as it shows there: only a solid ink can be held. */
const mutedOnTray = (theme: Theme): string => {
  const tray = inkOn(alpha(theme.palette.primary.main, ACCENT_ALPHA.pinnedTray), theme.palette.background.paper);
  return inkOnPrimaryWash(theme, inkOn(theme.palette.text.secondary, tray), [[ACCENT_ALPHA.pinnedTray]]);
};

export const pinnedLabelSx = (theme: Theme): CSSObject => ({
  fontWeight: PINNED.labelFontWeight,
  fontSize: rem(theme, PINNED.labelFontSize),
  lineHeight: PINNED.labelLineHeight,
  letterSpacing: `${PINNED.labelLetterSpacingEm}em`,
  textTransform: 'uppercase',
  color: mutedOnTray(theme),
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
  const brand = accent(theme, CHIP_WASHES);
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
      opacity: CHIP.removeOpacity,
      fontSize: rem(theme, CHIP.removeFontSize),
      lineHeight: CHIP.removeLineHeight,
      '&:hover': { background: alpha(tintOf(theme.palette.primary), ACCENT_ALPHA.chipRemoveHover), opacity: 1 },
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
  background: active ? alpha(tintOf(theme.palette.primary), ACCENT_ALPHA.activeRow) : 'transparent',
  boxShadow: active
    ? `inset 0 0 0 ${rem(theme, ROW.activeEdgeWidth)} ${alpha(theme.palette.primary.main, ACCENT_ALPHA.activeRowEdge)}`
    : 'none',
  '&:hover': {
    background: active
      ? alpha(tintOf(theme.palette.primary), ACCENT_ALPHA.activeRow)
      : theme.palette.action.hover,
  },
  '&:focus-visible': {
    outline: `${rem(theme, ROW.focusOutlineWidth)} solid ${theme.palette.primary.main}`,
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
  color: selected ? theme.palette.primary.main : theme.palette.text.secondary,
  fontWeight: selected ? ROW.selectedMetaFontWeight : ROW.metaFontWeight,
  flex: '0 0 auto',
});

/** The query hit inside a row label. */
export const markSx = (theme: Theme): CSSObject => ({
  background: uiInk(theme).highlightMark,
  color: 'inherit',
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
  border: `${rem(theme, CHECK_MARK.borderWidth)} solid ${state === 'off' ? theme.palette.divider : theme.palette.primary.main}`,
  borderRadius: rem(theme, CHECK_MARK.radius),
  background: state === 'off' ? theme.palette.background.paper : theme.palette.primary.main,
  display: 'grid',
  placeItems: 'center',
  transition: 'background .1s, border-color .1s',
  '& svg': {
    width: rem(theme, CHECK_MARK.iconSize),
    height: rem(theme, CHECK_MARK.iconSize),
    color: theme.palette.primary.contrastText,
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
    ? `${rem(theme, CHECK_MARK.radioOnBorderWidth)} solid ${theme.palette.primary.main}`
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

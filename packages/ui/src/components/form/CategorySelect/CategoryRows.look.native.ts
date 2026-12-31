import type { TextStyle, ViewStyle } from 'react-native';

import type { CategoryCheckState } from './category-tree';
import { TOUCH, type PressState, capsStyle, focusOutline, px, reachPast, type } from './CategorySelect.look.native';
import { CHECK_MARK, CHEVRON, LIST, METRICS, ROW, SECTION_HEAD, SKELETON } from './CategorySelect.metrics';
import { monoFamily } from '../../../platform/mono-family.native';
import { HIGHLIGHT_MARK } from '../../../tokens/ink.core';
import { roleMark, roleSelectedWord, roleWordOver } from '../../../tokens/role-paint';
import type { UiTheme } from '../../../tokens/theme';

/** What the native panel's list paints. */

export const rowHeight = (theme: UiTheme, sheet: boolean): number =>
  px(theme, sheet ? METRICS.sheetRowHeightPx : METRICS.rowHeightPx);

/** Against the tray's 1: next to all of what is missing is taken from the list. */
const LIST_GIVES_WAY = 1000;

/** Capped as on the web. In a short room it gives way before the tray does, down to one row. */
export const listStyle = (theme: UiTheme, sheet: boolean): ViewStyle => ({
  flexGrow: 0,
  flexShrink: LIST_GIVES_WAY,
  minHeight: rowHeight(theme, sheet),
  maxHeight: px(theme, sheet ? METRICS.sheetListMaxHeightPx : METRICS.listMaxHeightPx),
});

export const listContentStyle = (theme: UiTheme): ViewStyle => ({
  paddingTop: px(theme, LIST.paddingTop),
  paddingBottom: px(theme, LIST.paddingBottom),
});

/** The list's side padding is each cell's, so the chevron may reach into it. */
export const cellStyle = (theme: UiTheme): ViewStyle => ({ paddingHorizontal: px(theme, LIST.paddingX) });

const rowInset = (depth: number): number => (depth === 0 ? ROW.paddingX : depth * METRICS.rowIndentStepPx);

export const rowStyle = (theme: UiTheme, depth: number, sheet: boolean, state: PressState): ViewStyle => ({
  flexDirection: 'row',
  alignItems: 'center',
  gap: px(theme, ROW.gap),
  minHeight: rowHeight(theme, sheet),
  paddingLeft: px(theme, rowInset(depth)),
  paddingRight: px(theme, ROW.paddingX),
  borderRadius: px(theme, METRICS.rowRadiusPx),
  backgroundColor: state.pressed ? theme.palette.action.hover : 'transparent',
  ...focusOutline(theme, state.focused),
});

export const chevronSize = (theme: UiTheme): number => px(theme, METRICS.chevronButtonPx);

/** The chevron's press ends where the row's own control starts, and grows the other way. */
export function chevronStyle(theme: UiTheme, depth: number): ViewStyle {
  const end = px(theme, LIST.paddingX + rowInset(depth) + METRICS.chevronButtonPx + ROW.gap);
  return {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: end - TOUCH,
    width: TOUCH,
    paddingRight: px(theme, ROW.gap),
    alignItems: 'flex-end',
    justifyContent: 'center',
    outlineStyle: 'solid',
    outlineWidth: 0,
  };
}

/** The little a row's height is short of a finger's, above and below it. */
export const chevronReach = (theme: UiTheme, sheet: boolean): { top: number; bottom: number } => {
  const reach = reachPast(rowHeight(theme, sheet));
  return { top: reach, bottom: reach };
};

export const chevronPictureStyle = (theme: UiTheme, state: PressState): ViewStyle => ({
  width: chevronSize(theme),
  height: chevronSize(theme),
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: px(theme, CHEVRON.radius),
  backgroundColor: state.pressed ? theme.palette.action.hover : 'transparent',
  ...focusOutline(theme, state.focused),
});

export const controlSize = (theme: UiTheme): number => px(theme, METRICS.boxSizePx);

const controlBase = (theme: UiTheme): ViewStyle => ({
  width: controlSize(theme),
  height: controlSize(theme),
  flexShrink: 0,
  borderStyle: 'solid',
});

/** A ticked box's fill, and what is drawn on it. */
export const tickPaint = ({ palette: { primary } }: UiTheme): { fill: string; ink: string } => ({ fill: primary.main, ink: primary.contrastText });

export const checkboxStyle = (theme: UiTheme, state: CategoryCheckState): ViewStyle => {
  const { background, divider, primary } = theme.palette;
  return {
    ...controlBase(theme),
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: px(theme, CHECK_MARK.borderWidth),
    borderColor: state === 'off' ? divider : roleMark(theme, primary),
    borderRadius: px(theme, CHECK_MARK.radius),
    backgroundColor: state === 'off' ? background.paper : tickPaint(theme).fill,
  };
};

export const checkboxBarStyle = (theme: UiTheme): ViewStyle => ({
  width: px(theme, CHECK_MARK.barWidth),
  height: px(theme, CHECK_MARK.barHeight),
  borderRadius: px(theme, CHECK_MARK.barRadius),
  backgroundColor: tickPaint(theme).ink,
});

export const radioStyle = (theme: UiTheme, on: boolean): ViewStyle => ({
  ...controlBase(theme),
  borderWidth: px(theme, on ? CHECK_MARK.radioOnBorderWidth : CHECK_MARK.borderWidth),
  borderColor: on ? roleMark(theme, theme.palette.primary) : theme.palette.divider,
  borderRadius: controlSize(theme) / 2,
  backgroundColor: theme.palette.background.paper,
});

const nameInk = (theme: UiTheme, top: boolean): string => (top ? theme.palette.text.primary : theme.palette.text.secondary);

export const nameStyle = (theme: UiTheme, top: boolean): TextStyle => ({
  ...type(theme, ROW.nameFontSize, nameInk(theme, top)),
  flex: 1,
  minWidth: 0,
  fontWeight: top ? '600' : '400',
});

export const metaStyle = (theme: UiTheme, selected: boolean): TextStyle => ({
  ...type(theme, ROW.metaFontSize, selected ? roleSelectedWord(theme.palette.primary) : theme.palette.text.secondary),
  fontFamily: monoFamily(theme),
  flexShrink: 0,
  fontWeight: selected ? '600' : '500',
});

/** The mark is as light in both modes, so a dark theme's light ink gives way to a dark one on it. */
export const markStyle = (theme: UiTheme, top: boolean): TextStyle => ({
  backgroundColor: HIGHLIGHT_MARK,
  color: roleWordOver(theme, { main: nameInk(theme, top) }, HIGHLIGHT_MARK),
});

export const sectionHeadStyle = (theme: UiTheme): ViewStyle => ({
  paddingTop: px(theme, SECTION_HEAD.paddingTop),
  paddingHorizontal: px(theme, SECTION_HEAD.paddingX),
  paddingBottom: px(theme, SECTION_HEAD.paddingBottom),
});

export const sectionHeadTextStyle = (theme: UiTheme): TextStyle =>
  capsStyle(theme, SECTION_HEAD.fontSize, SECTION_HEAD.letterSpacingEm);

/** The web's margins collapse into one between two of them, which a `gap` is. */
export const skeletonsStyle = (theme: UiTheme): ViewStyle => ({
  gap: px(theme, SKELETON.marginY),
  paddingVertical: px(theme, SKELETON.marginY),
  paddingHorizontal: px(theme, LIST.paddingX + SKELETON.marginX),
});

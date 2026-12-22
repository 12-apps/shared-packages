import type { TextStyle, ViewStyle } from 'react-native';

import type { SettingsRailVariant } from './SettingsLayout.base';
import { openInk, smallTextStyle } from './SettingsLayout.look.native';
import {
  ACTIVE_ROW_OPACITY,
  BACK_LINK,
  GROUP,
  RAIL,
  ROW,
  SECTION_HEADER,
  SELECTED_ROW_OPACITY,
  SHELL,
  TOGGLE,
  TOUCH_TARGET,
} from './SettingsLayout.metrics';
import type { SettingsShape } from './SettingsLayout.shape.native';
import { alpha } from '../../../tokens/color';
import { MUI_TYPE, muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';

/** A radius given in steps of the theme's shape, as the web's `borderRadius: 1.5` is. */
const radius = (theme: UiTheme, steps: number): number => theme.radius.md * steps;

/** Text beside something else shrinks before it pushes that off the row. */
export const SHRINKS: ViewStyle = { flexShrink: 1, minWidth: 0 };

export function shellStyle({ spacing }: UiTheme, wide: boolean, fill: boolean, variant: SettingsRailVariant): ViewStyle {
  if (!wide) return { width: '100%', minWidth: 0, gap: spacing(SHELL.gap) };
  return {
    flexDirection: 'row',
    alignItems: 'stretch',
    width: '100%',
    minWidth: 0,
    gap: spacing(variant === 'card' ? SHELL.wideCardGap : SHELL.wideGap),
    ...(fill ? { height: '100%', minHeight: 0 } : {}),
  };
}

/** The box of a pane, and what is inside its border: a scroll view pads its content, not itself. */
export interface PaneStyle {
  readonly frame: ViewStyle;
  readonly inset?: ViewStyle;
}

export function railStyle({ palette }: UiTheme, wide: boolean, fill: boolean, variant: SettingsRailVariant): PaneStyle {
  if (!wide) return { frame: { width: '100%' } };
  const column: ViewStyle = { flexGrow: 0, flexShrink: 0, borderColor: palette.divider };
  if (variant === 'divided') {
    return { frame: { ...column, width: RAIL.width, borderEndWidth: 1 }, inset: { paddingEnd: RAIL.paddingEnd } };
  }
  return {
    frame: {
      ...column,
      width: RAIL.cardWidth,
      alignSelf: fill ? 'stretch' : 'flex-start',
      borderWidth: 1,
      borderRadius: RAIL.cardRadius,
      backgroundColor: palette.background.paper,
    },
    inset: { paddingHorizontal: RAIL.cardPaddingX, paddingVertical: RAIL.cardPaddingY },
  };
}

/** The panel is out of sight, never out of the tree: the open screen keeps what was typed in it. */
export function panelStyle({ wide, list }: SettingsShape): PaneStyle {
  if (list) return { frame: { display: 'none' } };
  return { frame: wide ? { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 } : { width: '100%', minWidth: 0 } };
}

export function railTitleStyle(theme: UiTheme): TextStyle {
  return { ...muiTypeStyle(theme, 'h6'), fontWeight: '700', color: theme.palette.text.primary };
}

export function toggleStyle(theme: UiTheme): ViewStyle {
  const { palette, spacing } = theme;
  return {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing(TOGGLE.gap),
    minHeight: TOUCH_TARGET,
    paddingHorizontal: spacing(TOGGLE.paddingX),
    paddingVertical: spacing(TOGGLE.paddingY),
    marginBottom: spacing(1),
    borderWidth: 1,
    borderColor: palette.divider,
    borderRadius: radius(theme, TOGGLE.radius),
  };
}

export function captionStyle(theme: UiTheme): TextStyle {
  return { ...muiTypeStyle(theme, 'caption'), color: theme.palette.text.secondary };
}

export function toggleLabelStyle(theme: UiTheme): TextStyle {
  return { ...muiTypeStyle(theme, 'body2'), fontWeight: `${TOGGLE.weight}`, color: theme.palette.text.primary };
}

export function emptyTextStyle(theme: UiTheme): TextStyle {
  return { ...muiTypeStyle(theme, 'body2'), color: theme.palette.text.secondary };
}

export function groupLabelStyle(theme: UiTheme): TextStyle {
  const caption = captionStyle(theme);
  return {
    ...caption,
    fontWeight: `${GROUP.weight}`,
    textTransform: 'uppercase',
    letterSpacing: (caption.fontSize ?? 0) * GROUP.trackingEm,
  };
}

/** The list of a group, in one column or two; each cell carries half of the gap on either side. */
export function groupListStyle({ spacing }: UiTheme, twoColumns: boolean): ViewStyle {
  const top: ViewStyle = { marginTop: spacing(GROUP.listGap) };
  if (!twoColumns) return top;
  return { ...top, flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -spacing(GROUP.columnGap) / 2 };
}

export function groupCellStyle({ spacing }: UiTheme, twoColumns: boolean): ViewStyle {
  const bottom: ViewStyle = { paddingBottom: spacing(ROW.marginBottom) };
  return twoColumns ? { ...bottom, width: '50%', paddingHorizontal: spacing(GROUP.columnGap) / 2 } : bottom;
}

/** What a rail row is drawn for. */
export interface RowState {
  readonly active: boolean;
  readonly card: boolean;
  readonly shape: SettingsShape;
  readonly pressed: boolean;
  readonly focused: boolean;
}

function rowGround({ palette }: UiTheme, { active, pressed }: RowState): ViewStyle | null {
  if (active) return { backgroundColor: alpha(palette.primary.main, pressed ? SELECTED_ROW_OPACITY : ACTIVE_ROW_OPACITY) };
  return pressed ? { backgroundColor: palette.action.hover } : null;
}

/** The ring sits inside the row, as the web's does: a scrolling rail would clip one outside it. */
export function focusRing({ palette }: UiTheme): ViewStyle {
  return {
    outlineStyle: 'solid',
    outlineWidth: ROW.focusWidth,
    outlineColor: palette.primary.main,
    outlineOffset: -ROW.focusWidth,
  };
}

export function rowStyle(theme: UiTheme, state: RowState): ViewStyle {
  const { spacing } = theme;
  const dense = state.card && state.shape.wide;
  return {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(ROW.gap),
    paddingHorizontal: spacing(2),
    paddingVertical: dense ? ROW.cardPaddingY : spacing(1),
    minHeight: dense ? ROW.cardMinHeight : state.shape.list ? TOUCH_TARGET : undefined,
    borderRadius: radius(theme, ROW.radius),
    ...rowGround(theme, state),
    ...(state.focused ? focusRing(theme) : {}),
  };
}

/** The open row reads in the primary's readable step; the rest in the body colour on a card, else quieter. */
export function rowInk(theme: UiTheme, active: boolean, card: boolean): string {
  if (active) return openInk(theme);
  return card ? theme.palette.text.primary : theme.palette.text.secondary;
}

export function rowTextStyle(theme: UiTheme, active: boolean, card: boolean): TextStyle {
  return {
    ...muiTypeStyle(theme, 'body2'),
    fontWeight: `${active ? ROW.activeWeight : ROW.weight}`,
    color: rowInk(theme, active, card),
    // MUI's `ListItemText` margin, which is what makes a row 44 high.
    marginVertical: 4,
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
  };
}

/** A label and its status word: one line, or the word on its own under a label it leaves no room. */
export function labelledStyle({ spacing }: UiTheme): ViewStyle {
  return {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing(ROW.gap),
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
  };
}

/**
 * The room a label asks for beside a word: its longest word whole, so the word
 * wraps before the label is broken inside one. A device has no `min-content`,
 * the web's width for this, so it is counted in letters. A label of one word is
 * its own measure. It never shrinks: the layout engine takes the only child that
 * both grows and shrinks for one that asks for nothing, and would not wrap.
 */
export function besideWordStyle(label: string, fontScale: number): TextStyle {
  const words = label.trim().split(/\s+/u);
  const longest = Math.max(...words.map(({ length }) => length));
  return {
    flexShrink: 0,
    maxWidth: '100%',
    flexBasis: words.length > 1 ? longest * ROW.letterEm * MUI_TYPE.body2.fontSize * fontScale : 'auto',
  };
}

export function backLinkStyle({ spacing }: UiTheme): ViewStyle {
  return {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing(BACK_LINK.gap),
    minHeight: TOUCH_TARGET,
    paddingEnd: spacing(BACK_LINK.paddingEnd),
  };
}

export function backLabelStyle(theme: UiTheme): TextStyle {
  return { ...smallTextStyle(theme, BACK_LINK.fontSize), flexShrink: 1, color: theme.palette.text.secondary };
}

/** Its own surface over the panel, with a rule under it: "you are here", above the strip that goes elsewhere. */
export function sectionHeaderStyle(theme: UiTheme): ViewStyle {
  const { palette, spacing } = theme;
  return {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing(SECTION_HEADER.gap),
    padding: spacing(SECTION_HEADER.padding),
    marginBottom: spacing(SECTION_HEADER.marginBottom),
    borderRadius: radius(theme, SECTION_HEADER.radius),
    borderBottomWidth: 1,
    borderBottomColor: palette.divider,
    backgroundColor: palette.background.paper,
  };
}

export function squareBackStyle(theme: UiTheme): ViewStyle {
  return {
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    borderWidth: 1,
    borderColor: theme.palette.divider,
    borderRadius: radius(theme, SECTION_HEADER.backRadius),
  };
}

export function sectionTitleStyle(theme: UiTheme): TextStyle {
  const { fontSize, weight, lineHeight } = SECTION_HEADER.title;
  return {
    ...smallTextStyle(theme, fontSize),
    lineHeight: fontSize * lineHeight,
    fontWeight: `${weight}`,
    color: theme.palette.text.primary,
  };
}

export function sectionDescriptionStyle(theme: UiTheme): TextStyle {
  const { fontSize, lineHeight } = SECTION_HEADER.description;
  return { ...smallTextStyle(theme, fontSize), lineHeight: fontSize * lineHeight, color: theme.palette.text.secondary };
}

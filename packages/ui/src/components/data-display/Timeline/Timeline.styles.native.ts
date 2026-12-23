import type { TextStyle, ViewStyle } from 'react-native';

import type { TimelineVariant } from './timeline-model';
import { TIMELINE_METRICS as M } from './Timeline.metrics';
import { alpha } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { CELEBRATION_GRADIENTS, ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { MUI_FONT_WEIGHT_MEDIUM, muiTypeStyle } from '../../../tokens/mui-type';
import { drop, WHITE } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';

/** A design px as the reader's font scale draws it: what `rem` is on the web. */
export type Scale = (px: number) => number;

const MEDIUM = `${MUI_FONT_WEIGHT_MEDIUM}` as const;

export const dotStyle = (theme: UiTheme, scale: Scale, color: string = theme.palette.primary.main): ViewStyle => ({
  width: scale(M.dot.size),
  height: scale(M.dot.size),
  borderRadius: scale(M.dot.size) / 2,
  borderWidth: M.dot.borderWidth,
  borderColor: theme.palette.background.paper,
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: color,
  boxShadow: drop(M.dot.shadow.offsetY, M.dot.shadow.blurRadius, alpha(color, M.dot.shadow.alpha)),
});

/** The dot of an entry with no icon: MUI's Circle fills 20 of the 24 units of its icon. */
const PLAIN_DISC = (M.dot.plainIconSize * 20) / 24;

export const plainDiscStyle = (theme: UiTheme, scale: Scale): ViewStyle => ({
  width: scale(PLAIN_DISC),
  height: scale(PLAIN_DISC),
  borderRadius: scale(PLAIN_DISC) / 2,
  backgroundColor: theme.palette.background.paper,
});

/** The line from this dot to the next one: across the gap between two entries, or the web's own length. */
export const connectorStyle = (theme: UiTheme, scale: Scale, horizontal: boolean): ViewStyle => ({
  position: 'absolute',
  backgroundColor: theme.palette.primary.main,
  ...(horizontal
    ? { left: scale(M.dot.size), top: scale(M.connector.inset), width: scale(M.connector.length), height: scale(M.connector.thickness) }
    : { top: scale(M.dot.size), left: scale(M.connector.inset), bottom: -theme.spacing(M.gapUnits), width: scale(M.connector.thickness) }),
});

export const cardStyle = (theme: UiTheme, variant: TimelineVariant, horizontal: boolean): ViewStyle => ({
  // Side by side the card grows down to its row's height; `flex: 1` there would give it none on a device.
  ...(horizontal ? { flexGrow: 1, maxWidth: '100%' } : { flex: 1 }),
  backgroundColor: alpha(theme.palette.background.paper, M.card.paperAlpha),
  borderWidth: 1,
  borderColor: alpha(theme.palette.divider, M.card.borderAlpha),
  borderRadius: theme.radius.md,
  boxShadow: ELEVATION_SHADOWS[1],
  ...(variant === 'compact'
    ? { padding: theme.spacing(M.card.compactPaddingUnits) }
    : { padding: M.mui.cardPadding, paddingBottom: M.mui.cardPaddingBottom }),
});

/** What the web's hover does to a card, for the finger that is on it. */
export const liftedStyle: ViewStyle = { transform: [{ translateY: M.card.liftY }], boxShadow: ELEVATION_SHADOWS[8] };

export const timestampStyle = (theme: UiTheme, textAlign: TextStyle['textAlign']): TextStyle => ({
  ...muiTypeStyle(theme, 'body1', M.timestamp.fontSize),
  fontWeight: MEDIUM,
  letterSpacing: M.timestamp.letterSpacing,
  textTransform: 'uppercase',
  textAlign,
  color: theme.palette.text.secondary,
});

export const titleStyle = (theme: UiTheme, variant: TimelineVariant, textAlign: TextStyle['textAlign']): TextStyle => ({
  ...muiTypeStyle(theme, variant === 'compact' ? 'body2' : 'h6'),
  fontWeight: variant === 'compact' ? MEDIUM : '600',
  marginTop: theme.spacing(0.5),
  textAlign,
  color: theme.palette.text.primary,
});

export const descriptionStyle = (theme: UiTheme, variant: TimelineVariant, textAlign: TextStyle['textAlign']): TextStyle => ({
  ...muiTypeStyle(theme, variant === 'compact' ? 'caption' : 'body2'),
  textAlign,
  color: theme.palette.text.secondary,
});

export const CLOSED: ViewStyle = { display: 'none' };

/** Side by side a card is as wide as its content, so closed details still hold their width: opening moves no card sideways. */
export const CLOSED_AT_WIDTH: ViewStyle & { visibility: 'hidden' } = { height: 0, marginTop: 0, overflow: 'hidden', visibility: 'hidden' };

/** A finger's 44 px over the 34 the toggle takes in its row. */
export const toggleStyle = (theme: UiTheme, focused: boolean): ViewStyle => ({
  width: M.mui.touchTarget,
  height: M.mui.touchTarget,
  margin: (M.mui.toggle - M.mui.touchTarget) / 2,
  borderRadius: M.mui.touchTarget / 2,
  alignItems: 'center',
  justifyContent: 'center',
  ...(focused ? focusRing(theme) : null),
});

export const focusRing = (theme: UiTheme): ViewStyle => ({
  outlineStyle: 'solid',
  outlineWidth: 2,
  outlineOffset: -2,
  outlineColor: theme.palette.primary.main,
});

export const chipStyle = (theme: UiTheme, scale: Scale): ViewStyle => ({
  minHeight: scale(M.chip.minHeight),
  maxWidth: '100%',
  justifyContent: 'center',
  paddingHorizontal: M.mui.chip.paddingHorizontal,
  paddingVertical: M.mui.chip.paddingVertical,
  borderRadius: M.mui.chip.radius,
  borderWidth: 1,
  borderColor: alpha(theme.palette.primary.main, M.chip.borderAlpha),
  backgroundColor: alpha(tintOf(theme.palette.primary), M.chip.fillAlpha),
});

export const chipTextStyle = (theme: UiTheme): TextStyle => ({
  ...muiTypeStyle(theme, 'body1', M.chip.fontSize),
  color: theme.palette.text.primary,
});

export const buttonStyle = (theme: UiTheme, pressed: boolean): ViewStyle => ({
  minWidth: M.mui.button.minWidth,
  alignItems: 'center',
  paddingVertical: M.mui.button.paddingVertical,
  paddingHorizontal: M.mui.button.paddingHorizontal,
  borderRadius: theme.radius.md,
  backgroundColor: CELEBRATION_GRADIENTS.violet[0],
  boxShadow: ELEVATION_SHADOWS[pressed ? 8 : 2],
});

/** The room round the button that makes a finger's 44 px of its 31. A long label wraps, as a web button's does. */
export const BUTTON_REACH: ViewStyle = (() => {
  const { lineHeight, paddingVertical } = M.mui.button;
  const missing = (M.mui.touchTarget - lineHeight - 2 * paddingVertical) / 2;
  return { paddingVertical: missing, marginVertical: -missing, flexShrink: 1 };
})();

export const buttonTextStyle = (theme: UiTheme): TextStyle => ({
  fontFamily: theme.typography.fontFamily,
  fontSize: M.mui.button.fontSize,
  lineHeight: M.mui.button.lineHeight,
  letterSpacing: M.mui.button.fontSize * M.mui.button.tracking,
  fontWeight: MEDIUM,
  textTransform: 'uppercase',
  textAlign: 'center',
  color: WHITE,
});

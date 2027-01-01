import type { TextStyle, ViewStyle } from 'react-native';

import type { AlertVariant } from './Alert.base';
import {
  ACTION_SLOT,
  ALERT_DENSE_PADDING_UNITS,
  ALERT_PADDING_UNITS,
  ALERT_RADIUS_UNITS,
  alertPalette,
  CLOSE_BUTTON,
  DESCRIPTION,
  GLOW,
  ICON_SLOT,
  MESSAGE_FONT_SIZE,
  MESSAGE_GAP_UNITS,
  MESSAGE_LINE_HEIGHT,
  TITLE,
} from './Alert.metrics';
import { alertNotice, type Notice, type NoticeInks } from '../../../tokens/notice';
import { backOnPage } from '../../../tokens/page-around';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';
import type { ColorValue } from '../../../tokens/vocabulary';

/**
 * THE PAINT, KEPT APART FROM THE STRUCTURE.
 *
 * `Alert.native.tsx` reads as what renders where; this file reads as
 * arithmetic — the px of `Alert.metrics.ts` and the colours of
 * `tokens/notice.ts`, both of which the web's `Alert.styles.tsx` reads too.
 */

export interface AlertLookArgs {
  variant: AlertVariant;
  color: ColorValue | undefined;
  glow: boolean;
  pulse: boolean;
  dense?: boolean;
}

export interface AlertLook {
  notice: Notice;
  root: ViewStyle;
}

/**
 * The root's paint. The web keeps `overflow: hidden` (its pulse wash is
 * clipped to the card, as it is here); only the glow opens it, because a
 * view's own shadow is clipped by its own overflow on a device.
 */
export function alertLook(theme: UiTheme, a: AlertLookArgs): AlertLook {
  const notice = alertNotice(theme, { variant: a.variant, role: alertPalette(backOnPage(theme), a.color ?? a.variant), glow: a.glow, pulse: a.pulse });
  const root: ViewStyle = {
    flexDirection: 'row',
    paddingVertical: theme.spacing(a.dense ? ALERT_DENSE_PADDING_UNITS : ALERT_PADDING_UNITS.vertical),
    paddingHorizontal: theme.spacing(ALERT_PADDING_UNITS.horizontal),
    borderRadius: theme.spacing(ALERT_RADIUS_UNITS),
    overflow: a.glow ? 'visible' : 'hidden',
    backgroundColor: notice.ground,
    ...(notice.edge ? { borderWidth: 1, borderColor: notice.edge } : {}),
    ...(a.glow ? { boxShadow: `0 0 ${GLOW.blur}px ${GLOW.spread}px ${notice.glow}` } : {}),
  };
  return { notice, root };
}

/** The message column: 8px between its lines, allowed to shrink so long text wraps beside the icon. */
export const messageSlotStyle = (theme: UiTheme): ViewStyle => ({
  flexDirection: 'column',
  gap: theme.spacing(MESSAGE_GAP_UNITS),
  flexShrink: 1,
  minWidth: 0,
});

/** A string child: MUI's `body2` letter-spacing at 0.95rem on the message's 1.5. */
export const messageTextStyle = (theme: UiTheme, ink: string): TextStyle => ({
  ...muiTypeStyle(theme, 'body2', MESSAGE_FONT_SIZE),
  lineHeight: MESSAGE_FONT_SIZE * MESSAGE_LINE_HEIGHT,
  color: ink,
});

/** MUI's `AlertTitle` (a `body1` Typography) at 1.05rem and 600, lifted 2px, 4px above a description. */
export const titleStyle = (theme: UiTheme, ink: string, hasDescription: boolean): TextStyle => ({
  ...muiTypeStyle(theme, 'body1', TITLE.fontSize),
  fontWeight: `${TITLE.fontWeight}`,
  color: ink,
  marginTop: TITLE.marginTop,
  marginBottom: hasDescription ? theme.spacing(TITLE.marginBottomUnits) : 0,
});

/** The description: 0.925rem on the message's 1.5, in the quieter ink. */
export const descriptionStyle = (theme: UiTheme, ink: string): TextStyle => ({
  ...muiTypeStyle(theme, 'body2', DESCRIPTION.fontSize),
  lineHeight: DESCRIPTION.fontSize * MESSAGE_LINE_HEIGHT,
  color: ink,
});

/** MUI's `.MuiAlert-icon` with the web's overrides: first-line aligned, 14px from the words, 2px down; `dense` has no padding. */
export const iconSlotStyle = (theme: UiTheme, dense?: boolean): ViewStyle => ({
  alignSelf: 'flex-start',
  alignItems: 'center',
  marginRight: theme.spacing(ICON_SLOT.marginRightUnits),
  paddingTop: dense ? 0 : theme.spacing(ICON_SLOT.paddingTopUnits),
  paddingBottom: dense ? 0 : ICON_SLOT.paddingBottom,
});

/** MUI's `.MuiAlert-action`: top-aligned, pushed to the right edge, 16px off the text. */
export const actionSlotStyle = (theme: UiTheme): ViewStyle => ({
  alignItems: 'flex-start',
  paddingTop: ACTION_SLOT.paddingTop,
  paddingLeft: theme.spacing(ACTION_SLOT.paddingLeftUnits),
  marginLeft: 'auto',
  marginRight: ACTION_SLOT.marginRight,
  // The words give way to it (a native view shrinks for nothing), never past half the row: a long action wraps there.
  maxWidth: '50%',
});

/** A string `action`: the web alert's own `body2`. */
export const actionTextStyle = (theme: UiTheme, ink: string): TextStyle => ({ ...muiTypeStyle(theme, 'body2'), color: ink });

/** MUI's small `IconButton`; pressed stands in for the web's hover (the word's ink over a faint wash). */
export const closeButtonStyle = (theme: UiTheme, { controlWash }: Notice, pressed: boolean): ViewStyle => ({
  padding: CLOSE_BUTTON.padding,
  borderRadius: theme.radius.full,
  backgroundColor: pressed ? controlWash : 'transparent',
});

export const closeInk = (inks: NoticeInks, pressed: boolean): string => (pressed ? inks.control : inks.close);

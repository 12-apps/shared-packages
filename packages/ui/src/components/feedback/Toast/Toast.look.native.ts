import type { TextStyle, ViewStyle } from 'react-native';

import type { ToastVariant } from './Toast.base';
import { toastSeverity } from './Toast.core';
import { TOAST, TOAST_ALERT, TOAST_BUTTON, TOAST_CLOSE, TOAST_GLASS } from './Toast.metrics';
import type { IconName } from '../../../icons/Icon.types';
import { alpha, darken, lighten } from '../../../tokens/color';
import { MUI_FONT_WEIGHT_MEDIUM, muiTypeStyle } from '../../../tokens/mui-type';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';

/** The paint, kept apart from the structure: MUI's standard `Alert` arithmetic on `UiTheme`. */
export interface ToastLook {
  /** What the words and the buttons are set in. */
  ink: string;
  iconColor: string;
  root: ViewStyle;
}

/** The glyph per variant; `null` for the promise, which shows a spinner. */
export function toastGlyph(variant: ToastVariant): { name: IconName; size: number } | null {
  const { size, fallbackSize } = TOAST_ALERT.icon;
  switch (variant) {
    case 'success':
      return { name: 'CheckCircle', size };
    case 'error':
      return { name: 'Error', size };
    case 'warning':
      return { name: 'Warning', size };
    case 'info':
      return { name: 'Info', size };
    case 'promise':
      return null;
    default:
      return { name: 'InfoOutlined', size: fallbackSize };
  }
}

function severityPalette(theme: UiTheme, variant: ToastVariant): UiPaletteColor {
  const severity = toastSeverity(variant);
  return theme.palette[severity === 'error' ? 'danger' : severity];
}

/**
 * The root's paint. `glass` is the paper with its primary hairline, OPAQUE: the
 * web's 0.1 wash is readable only over its blur, a device has no backdrop
 * filter, and a see-through toast is a defect (ADR 0128).
 */
export function toastLook(theme: UiTheme, variant: ToastVariant, glass: boolean): ToastLook {
  const palette = severityPalette(theme, variant);
  const light = theme.palette.mode === 'light';
  const fill = (light ? lighten : darken)(palette.light, TOAST_ALERT.fillShift);
  return {
    ink: (light ? darken : lighten)(palette.light, TOAST_ALERT.inkShift),
    iconColor: palette.main,
    root: {
      flexDirection: 'row',
      paddingVertical: TOAST_ALERT.paddingVertical,
      paddingHorizontal: TOAST_ALERT.paddingHorizontal,
      borderRadius: theme.spacing(TOAST.radiusUnits),
      backgroundColor: glass ? theme.palette.background.paper : fill,
      ...(glass
        ? {
            borderWidth: TOAST_GLASS.borderWidth,
            borderColor: alpha(theme.palette.primary.main, TOAST_GLASS.borderAlpha),
          }
        : {}),
    },
  };
}

export const messageTextStyle = (theme: UiTheme, ink: string): TextStyle => ({
  ...muiTypeStyle(theme, 'body2'),
  color: ink,
});

/** MUI's small text `Button` in its parent's ink; the wash stands in for the web's hover. */
export const actionButtonStyle = (ink: string, pressed: boolean): ViewStyle => ({
  minWidth: TOAST_BUTTON.minWidth,
  flexShrink: 1,
  alignItems: 'center',
  justifyContent: 'center',
  paddingVertical: TOAST_BUTTON.paddingVertical,
  paddingHorizontal: TOAST_BUTTON.paddingHorizontal,
  borderRadius: TOAST_BUTTON.radius,
  backgroundColor: pressed ? alpha(ink, TOAST_BUTTON.washAlpha) : 'transparent',
});

export const actionLabelStyle = (theme: UiTheme, ink: string): TextStyle => ({
  fontFamily: theme.typography.fontFamily,
  fontSize: TOAST_BUTTON.fontSize,
  fontWeight: `${MUI_FONT_WEIGHT_MEDIUM}`,
  lineHeight: TOAST_BUTTON.fontSize * TOAST_BUTTON.lineHeight,
  letterSpacing: TOAST_BUTTON.fontSize * TOAST_BUTTON.letterSpacingEm,
  textAlign: 'center',
  color: ink,
});

/** MUI's small `IconButton`. */
export const closeButtonStyle = (theme: UiTheme, ink: string, pressed: boolean): ViewStyle => ({
  flexShrink: 0,
  padding: TOAST_CLOSE.padding,
  borderRadius: theme.radius.full,
  backgroundColor: pressed ? alpha(ink, TOAST_CLOSE.washAlpha) : 'transparent',
});

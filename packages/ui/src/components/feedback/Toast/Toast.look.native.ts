import type { TextStyle, ViewStyle } from 'react-native';

import type { ToastVariant } from './Toast.base';
import { toastSeverity } from './Toast.core';
import { TOAST, TOAST_ALERT, TOAST_BUTTON, TOAST_GLASS } from './Toast.metrics';
import type { IconName } from '../../../icons/Icon.types';
import { MUI_FONT_WEIGHT_MEDIUM, muiTypeStyle } from '../../../tokens/mui-type';
import { toastNotice, type Notice } from '../../../tokens/notice';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';

/** The paint, kept apart from the structure: the px of `Toast.metrics.ts`, the colours of `tokens/notice.ts`. */
export interface ToastLook {
  notice: Notice;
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
  const notice = toastNotice(theme, palette, glass && 'opaque', variant === 'promise' ? theme.palette.primary.main : undefined);
  return {
    notice,
    root: {
      flexDirection: 'row',
      paddingVertical: TOAST_ALERT.paddingVertical,
      paddingHorizontal: TOAST_ALERT.paddingHorizontal,
      borderRadius: theme.spacing(TOAST.radiusUnits),
      backgroundColor: notice.ground,
      ...(glass
        ? {
            borderWidth: TOAST_GLASS.borderWidth,
            borderColor: notice.edge,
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
export const actionButtonStyle = ({ controlWash }: Notice, pressed: boolean): ViewStyle => ({
  minWidth: TOAST_BUTTON.minWidth,
  flexShrink: 1,
  alignItems: 'center',
  justifyContent: 'center',
  paddingVertical: TOAST_BUTTON.paddingVertical,
  paddingHorizontal: TOAST_BUTTON.paddingHorizontal,
  borderRadius: TOAST_BUTTON.radius,
  backgroundColor: pressed ? controlWash : 'transparent',
});

export const actionLabelStyle = (theme: UiTheme, ink: string): TextStyle => ({
  fontFamily: theme.typography.fontFamily,
  fontSize: TOAST_BUTTON.fontSize,
  fontWeight: `${MUI_FONT_WEIGHT_MEDIUM}`,
  lineHeight: TOAST_BUTTON.fontSize * TOAST_BUTTON.lineHeight,
  letterSpacing: TOAST_BUTTON.fontSize * TOAST_BUTTON.letterSpacingEm,
  color: ink,
});

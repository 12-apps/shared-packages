import type { TextStyle, ViewStyle } from 'react-native';

import type { ButtonVariant } from './Button.base';
import { disabledInk } from '../../../tokens/disabled-ink';
import type { UiTheme } from '../../../tokens/theme';

/**
 * MUI's disabled treatment per variant family, so a disabled button reads as one on both sides. Its label is in the
 * range the theme declares, on the fill or the bare page under it; on a soft ground, `on` is that ground.
 */
export function disabledPaint(theme: UiTheme, variant: ButtonVariant, on?: string): { container: ViewStyle; pressed: ViewStyle; label: TextStyle } {
  const filled = variant === 'solid' || variant === 'gradient' || variant === 'glass';
  return {
    container: filled
      ? { backgroundColor: theme.palette.action.disabledBackground, borderWidth: 0 }
      : variant === 'outline'
        ? { backgroundColor: 'transparent', borderWidth: 1, borderColor: theme.palette.action.disabledBackground }
        : { backgroundColor: 'transparent' },
    pressed: {},
    label: { color: disabledInk(theme, { filled, on: on === undefined ? undefined : [on] }) },
  };
}

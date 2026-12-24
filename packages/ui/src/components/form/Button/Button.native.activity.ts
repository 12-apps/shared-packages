import type { TextStyle, ViewStyle } from 'react-native';

import { heldColors } from './Button.held.colors';
import { buttonProgressColors } from './Button.progress.colors';
import type { ButtonProps, ButtonVariant } from './Button.types.native';
import { declaredPair } from '../../../tokens/declared-role';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';
import { useFormBusy } from '../FormHold/FormHold';

/** What the button is doing. Anything but `idle` takes no press. */
export type ButtonActivity = 'idle' | 'disabled' | 'loading' | 'progress' | 'held';

/** The props that turn a button off. A busy form holds one too, which no prop of its own says. */
export const buttonTakesNoPress = ({ progress, loading, disabled }: Pick<ButtonProps, 'progress' | 'loading' | 'disabled'>): boolean =>
  Boolean(progress || loading || disabled);

/**
 * The web's order (`Button.progress.tsx`): `progress` wins over `loading`, both
 * win over `disabled`, and only a `type="submit"` is held by its busy form, so
 * close, back and tabs stay live while a photo uploads.
 */
export function useButtonActivity({
  progress,
  loading,
  disabled,
  type,
}: Pick<ButtonProps, 'progress' | 'loading' | 'disabled' | 'type'>): ButtonActivity {
  const formBusy = useFormBusy();
  if (!buttonTakesNoPress({ progress, loading, disabled })) return type === 'submit' && formBusy ? 'held' : 'idle';
  if (progress) return 'progress';
  return loading ? 'loading' : 'disabled';
}

interface WaitingPaint {
  container: ViewStyle;
  label: Pick<TextStyle, 'color'>;
}

/**
 * The web's held look and progress track, laid over the variant's own paint. A
 * border turns transparent and keeps its width, so the button does not move.
 */
export function waitingPaint(theme: UiTheme, activity: ButtonActivity, palette: UiPaletteColor): WaitingPaint | null {
  if (activity === 'held') {
    const { backgroundColor, color } = heldColors(theme);
    return { container: { backgroundColor, borderColor: 'transparent' }, label: { color } };
  }
  if (activity === 'progress') {
    const { track } = buttonProgressColors(palette.main, palette.contrastText, theme.contrast.text, declaredPair(palette));
    return { container: { backgroundColor: track, borderColor: 'transparent' }, label: { color: palette.contrastText } };
  }
  return null;
}

interface DisabledPaint {
  container: ViewStyle;
  pressed: ViewStyle;
  label: TextStyle;
}

/** MUI's disabled treatment per variant family, so a disabled button reads as one on both sides. */
export function disabledPaint(theme: UiTheme, variant: ButtonVariant): DisabledPaint {
  const filled = variant === 'solid' || variant === 'gradient' || variant === 'glass';
  return {
    container: filled
      ? { backgroundColor: theme.palette.action.disabledBackground, borderWidth: 0 }
      : variant === 'outline'
        ? { backgroundColor: 'transparent', borderWidth: 1, borderColor: theme.palette.action.disabledBackground }
        : { backgroundColor: 'transparent' },
    pressed: {},
    label: { color: theme.palette.action.disabled },
  };
}

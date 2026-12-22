import type { TextStyle, ViewStyle } from 'react-native';

import { heldColors } from './Button.held.colors';
import { buttonProgressColors } from './Button.progress.colors';
import type { ButtonProps } from './Button.types.native';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';
import { useFormBusy } from '../FormHold/FormHold';

/** What the button is doing. Anything but `idle` takes no press. */
export type ButtonActivity = 'idle' | 'disabled' | 'loading' | 'progress' | 'held';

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
  if (progress) return 'progress';
  if (loading) return 'loading';
  if (disabled) return 'disabled';
  return type === 'submit' && formBusy ? 'held' : 'idle';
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
    const { track } = buttonProgressColors(palette.main, palette.contrastText, theme.contrast.text);
    return { container: { backgroundColor: track, borderColor: 'transparent' }, label: { color: palette.contrastText } };
  }
  return null;
}

/** A see-through button on a gradient card writes the card's ink, and a line of it, as on the web (`inkedOnCard`). */
export function paintOnCard(own: { container: ViewStyle; pressed: ViewStyle }, ink: string) {
  const edge = own.container.backgroundColor === 'transparent' ? { borderColor: ink } : null;
  return { container: { ...own.container, ...edge }, pressed: { ...own.pressed, ...edge }, label: { color: ink } };
}

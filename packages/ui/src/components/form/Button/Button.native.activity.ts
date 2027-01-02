import type { TextStyle, ViewStyle } from 'react-native';

import { heldColors } from './Button.held.colors';
import { buttonProgressColors } from './Button.progress.colors';
import type { ButtonProps } from './Button.types.native';
import { nodeHolds } from '../../../platform/node-holds.native';
import { plainText } from '../../../platform/text-children';
import { resolveContrast } from '../../../tokens/contrast.core';
import { movedFillLine } from '../../../tokens/control-ink';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';
import { useFormBusy } from '../FormHold/FormHold';

/** What the button is doing. Anything but `idle` takes no press. */
export type ButtonActivity = 'idle' | 'disabled' | 'loading' | 'progress' | 'held';

/** The props that turn a button off. A busy form holds one too, which no prop of its own says. */
export const buttonTakesNoPress = ({ progress, loading, disabled }: Pick<ButtonProps, 'progress' | 'loading' | 'disabled'>): boolean =>
  Boolean(progress || loading || disabled);

/** A busy form holds a submit and no other button (`useButtonActivity`). */
export const buttonHeldByForm = ({ type }: Pick<ButtonProps, 'type'>): boolean => type === 'submit';

/** The words the button shows. None with a component among the children, or an icon that may hold words: a name would leave those out. */
export const buttonVisibleText = ({ progress, children, icon }: ButtonProps): string | undefined =>
  nodeHolds(icon).words === '' ? (progress?.label ?? plainText(children) ?? undefined) : undefined;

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
    const { track } = buttonProgressColors(palette.main, palette.contrastText, resolveContrast(theme.contrast).text);
    const line = movedFillLine(theme, buttonProgressColors(palette.main, palette.contrastText).track, track);
    return { container: { backgroundColor: track, ...(line ? { borderWidth: FIELD_BORDER_WIDTH, borderColor: line } : { borderColor: 'transparent' }) }, label: { color: palette.contrastText } };
  }
  return null;
}

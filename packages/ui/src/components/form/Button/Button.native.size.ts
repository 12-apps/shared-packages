import type { ViewStyle } from 'react-native';

import { BUTTON_ICON_GAP_UNITS, BUTTON_SIZES, inlineTapHeight } from './Button.metrics';
import type { ButtonVariant } from './Button.types.native';
import { fieldHeightPx } from '../../../tokens/field-height.core';
import type { UiTheme } from '../../../tokens/theme';
import type { SizeValue } from '../../../tokens/vocabulary';

/** MUI's `min-width` for a button that carries a label. */
const MIN_WIDTH = 64;

export function sizeStyle(theme: UiTheme, size: SizeValue, iconOnly: boolean, hasIcon: boolean): ViewStyle {
  const metrics = BUTTON_SIZES[size];
  // The theme's field height for the size, as on the web: a button stands
  // level with the field beside it, and an icon-only one is that square.
  const height = fieldHeightPx(theme.fieldHeight, size);
  if (iconOnly) {
    return { padding: 0, minWidth: height, minHeight: height };
  }
  return {
    minHeight: height,
    paddingVertical: 0,
    paddingHorizontal: metrics.paddingHorizontal,
    minWidth: MIN_WIDTH,
    gap: hasIcon ? theme.spacing(BUTTON_ICON_GAP_UNITS) : undefined,
  };
}

/** `minTapHeight`: a floor under the size's own height, never below it (the web's `max()`). */
export function floorStyle(theme: UiTheme, size: SizeValue, minTapHeight: number | undefined): ViewStyle | null {
  if (minTapHeight === undefined) return null;
  return { minHeight: Math.max(fieldHeightPx(theme.fieldHeight, size), minTapHeight) };
}

/**
 * `inline`, as the web draws it under a finger: bare, as wide as its label, a
 * finger high. A device is always touched, so it always has the line of its
 * own (see NATIVE-NOTES.md). `null` on every variant but `text`.
 */
export function inlineStyle(
  inline: boolean | undefined,
  variant: ButtonVariant,
  minTapHeight: number | undefined,
): ViewStyle | null {
  if (!inline || variant !== 'text') return null;
  return { paddingHorizontal: 0, minWidth: 0, minHeight: inlineTapHeight(minTapHeight) };
}

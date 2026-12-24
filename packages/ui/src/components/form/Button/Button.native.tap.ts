import type { ViewStyle } from 'react-native';

import { BUTTON_ICON_GAP_UNITS, BUTTON_SIZES, INLINE_TAP_HEIGHT } from './Button.metrics';
import { fieldHeightPx } from '../../../tokens/field-height.core';
import type { UiTheme } from '../../../tokens/theme';
import type { SizeValue } from '../../../tokens/vocabulary';

type FieldSize = Parameters<typeof fieldHeightPx>[1];

/** MUI's `min-width` for a button that carries a label. */
const MIN_WIDTH = 64;

/** The size's own height and padding; the floors below raise them. */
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

/**
 * The native button's height floors, never below the size's own height (the
 * web's `max()`): `minTapHeight` raises it, and `inline` gives the action its
 * own 40px line as wide as its label (native is always a touch screen).
 */
export function tapFloors(theme: UiTheme, size: FieldSize, minTapHeight: number | undefined, inline: boolean | undefined): ViewStyle[] {
  const height = fieldHeightPx(theme.fieldHeight, size);
  const floors: ViewStyle[] = [];
  if (minTapHeight !== undefined) floors.push({ minHeight: Math.max(height, minTapHeight) });
  // `inline` keeps a taller `minTapHeight`: its 40px is a floor too, never a ceiling.
  if (inline) floors.push({ minHeight: Math.max(height, INLINE_TAP_HEIGHT, minTapHeight ?? 0), paddingHorizontal: 0, minWidth: 0, alignSelf: 'flex-start' });
  return floors;
}

import type { ViewStyle } from 'react-native';

import { INLINE_TAP_HEIGHT } from './Button.metrics';
import { fieldHeightPx } from '../../../tokens/field-height.core';
import type { UiTheme } from '../../../tokens/theme';

type FieldSize = Parameters<typeof fieldHeightPx>[1];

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

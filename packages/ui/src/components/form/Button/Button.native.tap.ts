import type { ViewStyle } from 'react-native';

import { BUTTON_DENSE_PADDING, BUTTON_ICON_GAP_UNITS, BUTTON_SIZES, INLINE_TAP_HEIGHT } from './Button.metrics';
import { fieldHeightPx } from '../../../tokens/field-height.core';
import type { UiTheme } from '../../../tokens/theme';
import type { SizeValue } from '../../../tokens/vocabulary';
import { parsePx, pxAsDp, type BoxPx } from '../../layout/Box/box-px';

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
 * own 40px line as wide as its label (native is always a touch screen), and no
 * narrower than `minTapWidth`. A
 * `minTapHeight` spelled `px(N)` is the height itself, in place of the size's
 * and of the inline line's, and an icon-only button's width too.
 */
export function tapFloors(theme: UiTheme, size: FieldSize, asked: number | BoxPx | undefined, inline: boolean | undefined, iconOnly = false, leastWidth?: number | BoxPx): ViewStyle[] {
  const minWidth = pxAsDp(leastWidth) ?? 0;
  const exact = parsePx(asked);
  if (exact !== null) {
    const line: ViewStyle = { paddingHorizontal: 0, minWidth, alignSelf: 'flex-start' };
    return [{ minHeight: exact, ...(iconOnly ? { minWidth: exact } : {}), ...(inline ? line : {}) }];
  }
  const minTapHeight = pxAsDp(asked);
  const height = fieldHeightPx(theme.fieldHeight, size);
  const floors: ViewStyle[] = [];
  if (minTapHeight !== undefined) floors.push({ minHeight: Math.max(height, minTapHeight) });
  // `inline` keeps a taller `minTapHeight`: its 40px is a floor too, never a ceiling.
  if (inline) floors.push({ minHeight: Math.max(height, INLINE_TAP_HEIGHT, minTapHeight ?? 0), paddingHorizontal: 0, minWidth, alignSelf: 'flex-start' });
  return floors;
}

/** What `shapeStyles` reads: `tapSize`, `paddingX`, `paddingY` and `dense`, and the two states that switch them off. */
interface ButtonShape {
  tapSize?: number | BoxPx;
  paddingX?: number | BoxPx;
  paddingY?: number | BoxPx;
  dense?: boolean;
  equalPart?: boolean;
  inline?: boolean;
  iconOnly: boolean;
}

/**
 * `tapSize` and `dense` (FUT-9132), laid over the size and the floors above so
 * each wins where it says it does. `tapSize`: a square of that many px with no
 * padding and no minimum, so it also wins over `minTapHeight`; a `width` of
 * its own is what keeps a `fullWidth` one from stretching in a column.
 * `paddingX`: that inline padding. `dense`: the size's one step down. None on
 * an `inline` button, `dense` not on an icon-only one; `tapSize` first, then
 * `paddingX`. `equalPart`: the width of its place, no minimum, no inline
 * padding, over those two. `paddingY`: that padding above and below, beside either of the two.
 */
export function shapeStyles(size: SizeValue, { tapSize, paddingX, paddingY, dense, equalPart, inline, iconOnly }: ButtonShape): ViewStyle[] {
  if (inline) return [];
  if (tapSize !== undefined) {
    const side = pxAsDp(tapSize);
    return [{ width: side, height: side, minWidth: 0, minHeight: 0, paddingHorizontal: 0, paddingVertical: 0 }];
  }
  const styles: ViewStyle[] = paddingY === undefined ? [] : [{ paddingVertical: pxAsDp(paddingY) }];
  if (equalPart) return [...styles, { width: '100%', minWidth: 0, paddingHorizontal: 0 }];
  if (paddingX !== undefined) return [...styles, { paddingHorizontal: pxAsDp(paddingX) }];
  return dense && !iconOnly ? [...styles, { paddingHorizontal: BUTTON_DENSE_PADDING[size] }] : styles;
}

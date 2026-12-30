import type { BoxBaseProps, BoxRadius } from './Box.base';
import type { UiTheme } from '../../../tokens/theme';

/** The corners that differ from `radius`, each in what `radius` takes: a step of the theme's scale, or px. */
export interface BoxCorners {
  topLeft?: BoxRadius | number;
  topRight?: BoxRadius | number;
  bottomRight?: BoxRadius | number;
  bottomLeft?: BoxRadius | number;
}

/** {@link BoxCorners} in px, under the names CSS and React Native share. */
export interface BoxCornersLayout {
  borderTopLeftRadius?: number;
  borderTopRightRadius?: number;
  borderBottomRightRadius?: number;
  borderBottomLeftRadius?: number;
}

const LONGHANDS = {
  topLeft: 'borderTopLeftRadius',
  topRight: 'borderTopRightRadius',
  bottomRight: 'borderBottomRightRadius',
  bottomLeft: 'borderBottomLeftRadius',
} as const satisfies Record<keyof BoxCorners, keyof BoxCornersLayout>;

/** A px corner or a step of the scale. A `BoxCorner` spelling is not one: each renderer writes it (`box-corner.ts`). */
export const radiusPx = (radius: BoxBaseProps['radius'], theme: UiTheme): number | undefined =>
  typeof radius === 'number' || radius === undefined ? radius : theme.radius[radius];

/** The corners a box names on their own, in px. One left out is no key at all, so it keeps the box's `radius`. */
export function cornersLayout(corners: BoxCorners | undefined, theme: UiTheme): BoxCornersLayout {
  const layout: BoxCornersLayout = {};
  for (const corner of Object.keys(LONGHANDS) as (keyof BoxCorners)[]) {
    const px = radiusPx(corners?.[corner], theme);
    if (px !== undefined) layout[LONGHANDS[corner]] = px;
  }
  return layout;
}

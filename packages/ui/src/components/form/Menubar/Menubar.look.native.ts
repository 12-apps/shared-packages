import type { ViewStyle } from 'react-native';

import { BAR_ELEVATION, GLOW, ITEM_WASH, MENUBAR_SIZES } from './Menubar.metrics';
import { type BarPaint, barPaint, groupPaint } from './Menubar.paint';
import type { MenubarProps } from './Menubar.types.native';
import { shareOf } from '../../../tokens/color';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { halo } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';

/** The bar's own box, the ink of everything the bar draws on it, and the ground of an item under a finger. */
export interface BarLook extends Pick<BarPaint, 'ink' | 'wash' | 'own'> {
  bar: ViewStyle;
}

/** The highest of the elevation shadows the kit holds that is not above the one asked for. */
function elevationShadow(elevation: number): ViewStyle {
  const steps = Object.keys(ELEVATION_SHADOWS).map(Number) as Array<keyof typeof ELEVATION_SHADOWS>;
  const step = steps.filter((each) => each <= elevation).pop();
  return { boxShadow: step === undefined ? 'none' : ELEVATION_SHADOWS[step] };
}

/** The wash under a finger: the ink's own. */
const washed = (ink: string): string => shareOf(ink, ITEM_WASH);

/** Each variant's own additions to the shared bar, over its surface and its glow. */
function variantStyle({ variant, elevation = BAR_ELEVATION }: MenubarProps, { line }: BarPaint): ViewStyle {
  switch (variant) {
    case 'glass':
      return { borderBottomWidth: 1, borderBottomColor: line };
    case 'elevated':
      return elevationShadow(elevation);
    case 'minimal':
      return { boxShadow: 'none' };
    case 'bordered':
      return { borderBottomWidth: 2, borderBottomColor: line };
    default:
      return {};
  }
}

export function barLook(theme: UiTheme, props: MenubarProps): BarLook {
  const { color = 'neutral', glow = false } = props;
  const paint = barPaint(theme, { ...props, color, role: theme.palette[color === 'neutral' ? 'primary' : color], washed });
  return {
    ...paint,
    // React Native has no gradient fill: the bar is painted in the first stop, held under the ink that both stops take.
    bar: { backgroundColor: paint.ground, ...(glow && { boxShadow: halo(GLOW.radius, paint.glow) }), ...variantStyle(props, paint) },
  };
}

/** What a `MenubarGroup` writes in, and lays under a finger. */
export const groupLook = (theme: UiTheme): ReturnType<typeof groupPaint> => groupPaint(theme, washed);

/** The room inside the bar: the web pads twice, on its `AppBar` and on its `Toolbar`. */
export function barPadding(theme: UiTheme, size: NonNullable<MenubarProps['size']>): ViewStyle {
  const { paddingVertical, paddingHorizontal } = MENUBAR_SIZES[size];
  return { paddingVertical: theme.spacing(paddingVertical), paddingHorizontal: theme.spacing(paddingHorizontal) };
}

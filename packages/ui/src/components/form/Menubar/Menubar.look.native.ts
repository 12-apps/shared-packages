import type { ViewStyle } from 'react-native';

import { barGlass, inkWithNoFill } from './Menubar.ink';
import { BAR_ELEVATION, GLOW, MENUBAR_SIZES } from './Menubar.metrics';
import type { MenubarProps } from './Menubar.types.native';
import { alpha } from '../../../tokens/color';
import { glassOf, inkOnGlass } from '../../../tokens/glass';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { halo } from '../../../tokens/shadow';
import { inkOver, type UiPaletteColor, type UiTheme } from '../../../tokens/theme';
import { wordHere } from '../../../tokens/words-on-fill';
import { fillUnderInk } from '../Button/Button.hover';

type Color = NonNullable<MenubarProps['color']>;

/** The bar's own paint, and the ink of everything the bar draws on it. */
export interface BarLook {
  bar: ViewStyle;
  ink: string;
}

/** `neutral` is the paper and its text; what glows or blends borrows the primary, as on the web. */
const accentOf = (theme: UiTheme, color: Color): UiPaletteColor =>
  theme.palette[color === 'neutral' ? 'primary' : color];

/** The highest of the elevation shadows the kit holds that is not above the one asked for. */
function elevationShadow(elevation: number): ViewStyle {
  const steps = Object.keys(ELEVATION_SHADOWS).map(Number) as Array<keyof typeof ELEVATION_SHADOWS>;
  const step = steps.filter((each) => each <= elevation).pop();
  return { boxShadow: step === undefined ? 'none' : ELEVATION_SHADOWS[step] };
}

function gradientLook(accent: UiPaletteColor, blended: boolean): BarLook {
  const ink = accent.contrastText;
  if (!blended) return { bar: { backgroundColor: accent.main }, ink };
  // React Native has no gradient fill: the first stop, held under the ink that both stops take.
  const held = inkOver([accent.light, accent.dark], ink);
  return { bar: { backgroundColor: fillUnderInk(accent.light, held, ABSOLUTE_INK) }, ink: held };
}

/** Each variant's own additions to the shared bar, over its surface and its glow. */
function variantStyle(theme: UiTheme, props: MenubarProps): ViewStyle {
  const { palette } = theme;
  const { variant, color = 'neutral', glass, elevation = BAR_ELEVATION } = props;
  switch (variant) {
    case 'glass':
      return {
        backgroundColor: glassOf(barGlass(theme, glass)),
        borderBottomWidth: 1,
        borderBottomColor: alpha(palette.divider, 0.1),
      };
    case 'elevated':
      return elevationShadow(elevation);
    case 'minimal':
      return { boxShadow: 'none' };
    case 'bordered':
      return { borderBottomWidth: 2, borderBottomColor: color === 'neutral' ? palette.divider : palette[color].main };
    default:
      return {};
  }
}

/** The ink on the bar. A brand's is for the brand's fill: on the glass (the paper's) the bar writes in the page's, and with no fill in {@link inkWithNoFill}'s. */
function barInk(theme: UiTheme, { variant, color = 'neutral', transparent, glass }: MenubarProps): string {
  const { palette } = theme;
  if (variant === 'glass') return inkOnGlass(theme, palette.text.primary, barGlass(theme, glass), ABSOLUTE_INK);
  if (color === 'neutral') return wordHere(theme, 'primary');
  const own = palette[color].contrastText;
  return transparent ? inkWithNoFill(theme, own, ABSOLUTE_INK) : own;
}

export function barLook(theme: UiTheme, props: MenubarProps): BarLook {
  const { palette } = theme;
  const { variant, color = 'neutral', glow = false, gradient = false, transparent = false } = props;
  const accent = accentOf(theme, color);
  const glowing: ViewStyle = glow ? { boxShadow: halo(GLOW.radius, alpha(accent.main, GLOW.alpha)) } : {};
  if (variant === 'gradient') {
    const { bar, ink } = gradientLook(accent, gradient);
    return { bar: { ...bar, ...glowing }, ink };
  }
  const surface = color === 'neutral' ? palette.background.paper : palette[color].main;
  return {
    bar: {
      backgroundColor: transparent ? 'transparent' : surface,
      ...glowing,
      ...variantStyle(theme, props),
    },
    ink: barInk(theme, props),
  };
}

/** The room inside the bar: the web pads twice, on its `AppBar` and on its `Toolbar`. */
export function barPadding(theme: UiTheme, size: NonNullable<MenubarProps['size']>): ViewStyle {
  const { paddingVertical, paddingHorizontal } = MENUBAR_SIZES[size];
  return { paddingVertical: theme.spacing(paddingVertical), paddingHorizontal: theme.spacing(paddingHorizontal) };
}

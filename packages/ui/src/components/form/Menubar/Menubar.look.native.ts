import type { ViewStyle } from 'react-native';

import { BAR_ELEVATION, GLOW, MENUBAR_SIZES } from './Menubar.metrics';
import type { MenubarProps } from './Menubar.types.native';
import { alpha } from '../../../tokens/color';
import { tintOf, tintStep } from '../../../tokens/declared-role';
import { inkOverWash, pageGrounds } from '../../../tokens/hold-contrast';
import { ABSOLUTE_INK, ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { onSurface, pageAround } from '../../../tokens/page-around';
import { onGrounds, solidGround } from '../../../tokens/palette-role';
import { halo } from '../../../tokens/shadow';
import type { Ground } from '../../../tokens/surface-theme';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';
import { gradientPaint } from '../Button/Button.native.paint';

/** The share of its own ink a pressed button lays over what it stands on. */
const PRESSED_WASH = 0.08;

type Color = NonNullable<MenubarProps['color']>;

/** The bar's own paint, and the ink of everything the bar draws on it. */
export interface BarLook {
  bar: ViewStyle;
  ink: string;
  /** What a pressed button of the bar paints: on a filled bar the role's hover, which the ink reads on. */
  pressed: string;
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

/**
 * A bar filled with a role, as the web's `filledGround`: one ink that reads on the fill and on its
 * hover. React Native has no gradient fill, so a blended bar paints the first stop, as a Button does.
 */
function filledLook(theme: UiTheme, accent: UiPaletteColor, blended = false): BarLook {
  if (blended) {
    const { container, pressed, label } = gradientPaint([accent.light, accent.dark], accent, theme);
    return { bar: container, ink: String(label.color), pressed: String(pressed.backgroundColor) };
  }
  const { main, contrastText, hover } = solidGround(theme, accent);
  return { bar: { backgroundColor: main }, ink: contrastText, pressed: hover };
}

/** A bar with no fill of a role: a pressed button washes it with the ink, as the web's hover does. */
export const openLook = (bar: ViewStyle, ink: string): BarLook => ({ bar, ink, pressed: alpha(ink, PRESSED_WASH) });

/** The ink of a bar that shows the page through `paper`'s share of the paper, as the web's `seeThroughInk`. */
function seeThroughInk(around: UiTheme, paper: number): string {
  const theme = onSurface(around);
  const { background, text } = theme.palette;
  return inkOverWash(text.primary, background.paper, pageGrounds(theme), paper, ABSOLUTE_INK, theme.contrast.text);
}

/** How much of the paper a glass bar lays over what is under it. */
const glassPaper = (glass: boolean | undefined): number => (glass ? 0.1 : 0.8);

/** Each variant's own additions to the shared bar, over its surface and its glow. */
function variantStyle(theme: UiTheme, props: MenubarProps): ViewStyle {
  const { palette } = theme;
  const { variant, color = 'neutral', glass, elevation = BAR_ELEVATION } = props;
  switch (variant) {
    case 'glass':
      return {
        backgroundColor: alpha(palette.background.paper, glassPaper(glass)),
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

/** The bar before its variant's own additions. A glass bar shows the page, whatever its colour. */
function surfaceLook(theme: UiTheme, props: MenubarProps): BarLook {
  const { palette } = theme;
  const { variant, color = 'neutral', glass, transparent = false } = props;
  if (variant === 'glass') return openLook({}, seeThroughInk(theme, glassPaper(glass)));
  if (transparent) return openLook({ backgroundColor: 'transparent' }, seeThroughInk(theme, 0));
  if (color === 'neutral') return openLook({ backgroundColor: palette.background.paper }, palette.text.primary);
  return filledLook(theme, palette[color]);
}

const isPaperBar = ({ variant, color = 'neutral', transparent = false }: MenubarProps): boolean =>
  color === 'neutral' && !transparent && variant !== 'glass' && variant !== 'gradient';

/** The theme the bar takes its own paint from: a bar of paper is a page of its own, any other stands on what is behind it. */
const barTheme = (around: UiTheme, props: MenubarProps): UiTheme => (isPaperBar(props) ? (pageAround(around) ?? around) : onGrounds(around));

/** The fill of a bar of `accent` as the host typed it: a blended one paints its first stop. */
const typedFill = (accent: UiPaletteColor, { variant, gradient = false }: MenubarProps): string =>
  variant === 'gradient' && gradient ? tintStep(accent, 'light') : tintOf(accent);

/** What the bar hands to what it holds, as the web's `barGround`: `painted` is the fill of its own look. */
export function barGround(around: UiTheme, props: MenubarProps, painted: ViewStyle['backgroundColor']): { paper: boolean; fill?: string | Ground | null } {
  const { variant, color = 'neutral', transparent = false } = props;
  if (isPaperBar(props)) return { paper: true, fill: null };
  if (variant === 'glass') return { paper: false, fill: String(painted) };
  // A wash around a transparent bar is still behind what it holds.
  if (transparent && variant !== 'gradient') return { paper: false, fill: around.washedOn ? undefined : null };
  return { paper: false, fill: { fills: [String(painted)], typed: [typedFill(accentOf(barTheme(around, props), color), props)] } };
}

export function barLook(around: UiTheme, props: MenubarProps): BarLook {
  const { variant, color = 'neutral', glow = false, gradient = false } = props;
  const theme = barTheme(around, props);
  const accent = accentOf(theme, color);
  const glowing: ViewStyle = glow ? { boxShadow: halo(GLOW.radius, alpha(accent.main, GLOW.alpha)) } : {};
  const { bar, ...inks } = variant === 'gradient' ? filledLook(theme, accent, gradient) : surfaceLook(theme, props);
  return { bar: { ...bar, ...glowing, ...variantStyle(theme, props) }, ...inks };
}

/** The room inside the bar: the web pads twice, on its `AppBar` and on its `Toolbar`. */
export function barPadding(theme: UiTheme, size: NonNullable<MenubarProps['size']>): ViewStyle {
  const { paddingVertical, paddingHorizontal } = MENUBAR_SIZES[size];
  return { paddingVertical: theme.spacing(paddingVertical), paddingHorizontal: theme.spacing(paddingHorizontal) };
}

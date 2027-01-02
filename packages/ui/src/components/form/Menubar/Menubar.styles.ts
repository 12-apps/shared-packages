import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { GLOW, MENUBAR_SIZES } from './Menubar.metrics';
import { type BarPaint, barPaint, groupPaint } from './Menubar.paint';
import type { MenubarProps } from './Menubar.types';
import { roleGradient, roleTyped } from '../../../tokens/role-paint';
import { accentFor, rem } from '../../../tokens/scales';
import { focusRingStyles } from '../Button/Button.focus';
import { pressMarkStyles } from '../Button/Button.ripple';

type Size = NonNullable<MenubarProps['size']>;
type Color = NonNullable<MenubarProps['color']>;
type Variant = NonNullable<MenubarProps['variant']>;

export const sizeStyles = (theme: Theme, size: Size): CSSObject => {
  const { minHeight, fontSize, paddingVertical, paddingHorizontal } = MENUBAR_SIZES[size] ?? MENUBAR_SIZES.md;
  return {
    minHeight: rem(theme, minHeight),
    fontSize: rem(theme, fontSize),
    padding: theme.spacing(paddingVertical, paddingHorizontal),
  };
};

/** How often the glass lies under the words of a horizontal bar: the header paints it once, and the toolbar inside it twice more. */
const GLASS_LAYERS = 3;

export const glassLayers = (vertical: boolean): number => (vertical ? 1 : GLASS_LAYERS);

/** The toolbar's share of a horizontal glass bar: all the layers the header does not paint, and no second blur, which would draw the header's glass again. */
export const innerGlass = (variant: Variant, { inner }: BarPaint): CSSObject => (variant === 'glass' ? { backgroundColor: inner, backdropFilter: 'none' } : {});

/** MUI's own wash under a text button, which is the primary's whatever the bar is painted in. */
const washOf =
  ({ palette }: Theme) =>
  (): string =>
    roleTyped(palette.primary, palette.action.hoverOpacity);

/** The bar's colours on the web, where `danger` is MUI's `error`. */
export const webBarPaint = (theme: Theme, { color, vertical = false, ...props }: Pick<MenubarStyleFlags, 'variant' | 'color' | 'glass' | 'gradient' | 'transparent' | 'vertical'>): BarPaint =>
  barPaint(theme, { ...props, color, role: accentFor(theme, color === 'neutral' ? 'primary' : color), layers: glassLayers(vertical), washed: washOf(theme) });

export const webGroupPaint = (theme: Theme): ReturnType<typeof groupPaint> => groupPaint(theme, washOf(theme));

/**
 * A text button of the bar: its ink, its wash under a pointer, and the library Button's own ring and press mark.
 * The press states no ink again, so a colour a screen writes for the button stays on under it.
 */
export const barButtonStyles = (theme: Theme, color: string, wash: string): CSSObject => ({
  color,
  '&:hover': { backgroundColor: wash },
  ...pressMarkStyles(theme),
  ...focusRingStyles(theme, 'outline'),
});

interface MenubarStyleFlags {
  variant: Variant;
  size: Size;
  color: Color;
  glow: boolean;
  pulse: boolean;
  glass: boolean;
  gradient: boolean;
  blur: boolean;
  transparent: boolean;
  elevation: number;
  /** A vertical bar has no header: only its toolbar is painted. */
  vertical?: boolean;
}

/** A bar's flags, with the colours the bar is painted in. */
type Painted = MenubarStyleFlags & { paint: BarPaint };

const blurred = (theme: Theme, blur: boolean): CSSObject => (blur ? { backdropFilter: `blur(${rem(theme, 10)})` } : {});

/**
 * Each variant's own additions to the shared bar. The `glass` and `gradient`
 * arms deliberately do not take the blur spread: glass sets its own
 * backdropFilter, and a blurred gradient loses the gradient.
 */
const SURFACES: Record<Variant, (theme: Theme, bar: Painted) => CSSObject> = {
  glass: (theme, { paint }) => ({
    backgroundColor: paint.ground,
    backdropFilter: `blur(${rem(theme, 20)})`,
    borderBottom: `1px solid ${paint.line}`,
  }),

  gradient: (_theme, { paint: { own = [] } }) => ({
    background: own.length > 1 ? roleGradient(135, ...own) : own[0],
  }),

  elevated: (theme, { blur, elevation }) => ({
    ...blurred(theme, blur),
    boxShadow: theme.shadows[elevation],
  }),

  minimal: (theme, { blur }) => ({
    ...blurred(theme, blur),
    boxShadow: 'none',
    borderBottom: 'none',
  }),

  bordered: (theme, { blur, paint }) => ({
    ...blurred(theme, blur),
    borderBottom: `${rem(theme, 2)} solid ${paint.line}`,
  }),

  default: (theme, { blur }) => blurred(theme, blur),
};

export const barStyles = (theme: Theme, flags: MenubarStyleFlags): CSSObject => {
  const { variant, size, glow, pulse } = flags;
  const paint = webBarPaint(theme, flags);

  return {
    transition: theme.transitions.create(['all'], {
      duration: theme.transitions.duration.standard,
    }),
    ...sizeStyles(theme, size),
    backgroundColor: paint.ground,
    color: paint.ink,
    ...(glow && { boxShadow: `0 0 ${rem(theme, GLOW.radius)} ${paint.glow}` }),
    ...(pulse && {
      animation: 'pulse 2s infinite',
      '@keyframes pulse': {
        '0%': { opacity: 1 },
        '50%': { opacity: 0.8 },
        '100%': { opacity: 1 },
      },
    }),
    ...(SURFACES[variant] ?? SURFACES.default)(theme, { ...flags, paint }),
  };
};

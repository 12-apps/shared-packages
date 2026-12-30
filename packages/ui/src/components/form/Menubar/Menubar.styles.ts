import { alpha } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { barGlass, inkWithNoFill } from './Menubar.ink';
import { MENUBAR_SIZES } from './Menubar.metrics';
import type { MenubarProps } from './Menubar.types';
import { brandRamp } from '../../../tokens/brand-ramp';
import { glassOf, inkOnGlass } from '../../../tokens/glass';
import { absoluteInk } from '../../../tokens/ink';
import { accentFor, rem } from '../../../tokens/scales';
import { wordHere } from '../../../tokens/words-on-fill';

type Size = NonNullable<MenubarProps['size']>;
type Variant = NonNullable<MenubarProps['variant']>;
type Color = NonNullable<MenubarProps['color']>;

export const sizeStyles = (theme: Theme, size: Size): CSSObject => {
  const { minHeight, fontSize, paddingVertical, paddingHorizontal } = MENUBAR_SIZES[size] ?? MENUBAR_SIZES.md;
  return {
    minHeight: rem(theme, minHeight),
    fontSize: rem(theme, fontSize),
    padding: theme.spacing(paddingVertical, paddingHorizontal),
  };
};

/** `default` is not a palette entry — it means the paper surface and its text. */
const accentOf = (theme: Theme, color: Color) =>
  color === 'neutral' ? theme.palette.primary.main : accentFor(theme, color).main;

const colorStyles = (theme: Theme, color: Color, transparent: boolean): CSSObject => {
  const surface =
    color === 'neutral'
      ? { backgroundColor: theme.palette.background.paper, color: wordHere(theme, 'primary') }
      : { backgroundColor: accentFor(theme, color).main, color: accentFor(theme, color).contrastText };

  if (!transparent) return surface;
  return { backgroundColor: 'transparent', color: color === 'neutral' ? surface.color : inkWithNoFill(theme, surface.color, absoluteInk(theme)) };
};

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

/**
 * How often the glass lies under the words of a horizontal bar: `Menubar` paints the bar's rule on the header and again
 * on the toolbar inside it, and the toolbar's blur draws the header's glass once more.
 */
const GLASS_LAYERS = 3;

/**
 * Each variant's own additions to the shared bar. The `glass` and `gradient`
 * arms deliberately do not take the blur spread: glass sets its own
 * backdropFilter, and a blurred gradient loses the gradient.
 */
const SURFACES: Record<Variant, (theme: Theme, flags: MenubarStyleFlags) => CSSObject> = {
  glass: (theme, { glass, vertical }) => ({
    backgroundColor: glassOf(barGlass(theme, glass)),
    // The glass is the paper's whatever `color` says, and so is the ink on it.
    color: inkOnGlass(theme, theme.palette.text.primary, { ...barGlass(theme, glass), layers: vertical ? 1 : GLASS_LAYERS }, absoluteInk(theme)),
    backdropFilter: `blur(${rem(theme, 20)})`,
    borderBottom: `1px solid ${alpha(theme.palette.divider, 0.1)}`,
  }),

  gradient: (theme, { color, gradient }) => {
    // `neutral` borrows primary for the gradient, as this branch always did.
    const role = color === 'neutral' ? 'primary' : color;
    const accent = brandRamp(theme, role, accentFor(theme, role));
    return {
      background: gradient
        ? `linear-gradient(135deg, ${accent.light}, ${accent.hover ?? accent.dark})`
        : accent.main,
      color: accent.runInk,
    };
  },

  elevated: (theme, { blur, elevation }) => ({
    ...(blur && { backdropFilter: `blur(${rem(theme, 10)})` }),
    boxShadow: theme.shadows[elevation],
  }),

  minimal: (theme, { blur }) => ({
    ...(blur && { backdropFilter: `blur(${rem(theme, 10)})` }),
    boxShadow: 'none',
    borderBottom: 'none',
  }),

  bordered: (theme, { blur, color }) => ({
    ...(blur && { backdropFilter: `blur(${rem(theme, 10)})` }),
    borderBottom: `${rem(theme, 2)} solid ${
      color === 'neutral' ? theme.palette.divider : accentFor(theme, color).main
    }`,
  }),

  default: (theme, { blur }) => ({ ...(blur && { backdropFilter: `blur(${rem(theme, 10)})` }) }),
};

export const barStyles = (theme: Theme, flags: MenubarStyleFlags): CSSObject => {
  const { variant, size, color, glow, pulse, transparent } = flags;

  return {
    transition: theme.transitions.create(['all'], {
      duration: theme.transitions.duration.standard,
    }),
    ...sizeStyles(theme, size),
    ...colorStyles(theme, color, transparent),
    ...(glow && { boxShadow: `0 0 ${rem(theme, 20)} ${alpha(accentOf(theme, color), 0.4)}` }),
    ...(pulse && {
      animation: 'pulse 2s infinite',
      '@keyframes pulse': {
        '0%': { opacity: 1 },
        '50%': { opacity: 0.8 },
        '100%': { opacity: 1 },
      },
    }),
    ...(SURFACES[variant] ?? SURFACES.default)(theme, flags),
  };
};

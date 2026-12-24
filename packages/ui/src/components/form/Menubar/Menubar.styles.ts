import { alpha } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { MENUBAR_SIZES } from './Menubar.metrics';
import type { MenubarProps } from './Menubar.types';
import { blend } from '../../../tokens/color';
import { themeContrast } from '../../../tokens/contrast';
import { inkOverWash, pageGrounds } from '../../../tokens/hold-contrast';
import { absoluteInk } from '../../../tokens/ink';
import { onSurface, themeUnder } from '../../../tokens/page-around';
import { onGrounds } from '../../../tokens/palette-role';
import { accentFor, rem } from '../../../tokens/scales';
import { filledGround } from '../Button/Button.on-ground';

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

/**
 * The ink of a bar that shows the page through: `contrastText` is chosen for the
 * role's own fill, and white on a see-through bar read 1.00:1 on a light page.
 * `paper` is how much of the paper the bar lays over what is under it: once in
 * its padding, twice under the words, as the bar and its toolbar both wear it.
 */
const seeThroughInk = (around: Theme, paper: number): string => {
  // What a filled Box paints is behind the bar as much as a gradient Card's stops are.
  const theme = onSurface(around);
  const { background, text } = theme.palette;
  const under = paper === 0 ? pageGrounds(theme) : pageGrounds(theme).map((ground) => blend(ground, background.paper, paper));
  return inkOverWash(text.primary, background.paper, under, paper, absoluteInk(theme), themeContrast(theme).text);
};

/** A bar filled with a role. A menu is a portal, or its own paper. */
const onFill = (theme: Theme, color: Color, gradient = false) => filledGround(theme, color, '.MuiToolbar-root', gradient ? 'light' : undefined);

const colorStyles = (theme: Theme, color: Color, transparent: boolean): CSSObject => {
  if (transparent) return { backgroundColor: 'transparent', color: seeThroughInk(theme, 0) };
  if (color === 'neutral') return { backgroundColor: theme.palette.background.paper, color: theme.palette.text.primary };
  const { from, inks } = onFill(theme, color);
  return { backgroundColor: from, ...inks };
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
}

/**
 * Each variant's own additions to the shared bar. The `glass` and `gradient`
 * arms deliberately do not take the blur spread: glass sets its own
 * backdropFilter, and a blurred gradient loses the gradient.
 */
const SURFACES: Record<Variant, (theme: Theme, flags: MenubarStyleFlags) => CSSObject> = {
  glass: (theme, { glass }) => ({
    backgroundColor: alpha(theme.palette.background.paper, glass ? 0.1 : 0.8),
    color: seeThroughInk(theme, glass ? 0.1 : 0.8),
    backdropFilter: `blur(${rem(theme, 20)})`,
    borderBottom: `1px solid ${alpha(theme.palette.divider, 0.1)}`,
  }),

  gradient: (theme, { color, gradient }) => {
    // `neutral` borrows primary for the gradient, as this branch always did.
    const { from, hover, inks } = onFill(theme, color === 'neutral' ? 'primary' : color, gradient);
    return { background: gradient ? `linear-gradient(135deg, ${from}, ${hover})` : from, ...inks };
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

const isPaperBar = ({ variant, color, transparent }: MenubarStyleFlags): boolean =>
  color === 'neutral' && !transparent && variant !== 'glass' && variant !== 'gradient';

export const barStyles = (around: Theme, flags: MenubarStyleFlags): CSSObject => {
  const { variant, size, color, glow, pulse, transparent } = flags;
  // A bar of paper is a page of its own; any other stands on what is behind it.
  const theme = isPaperBar(flags) ? themeUnder(around) : onGrounds(around);

  return {
    transition: theme.transitions.create(['all'], {
      duration: theme.transitions.duration.standard,
    }),
    ...sizeStyles(theme, size),
    // A glass bar shows the page, whatever its colour.
    ...colorStyles(theme, variant === 'glass' ? 'neutral' : color, transparent),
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

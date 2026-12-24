import { alpha } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { MENUBAR_SIZES } from './Menubar.metrics';
import type { MenubarProps } from './Menubar.types';
import { blend } from '../../../tokens/color';
import { themeContrast } from '../../../tokens/contrast';
import { inkOverWash, pageGrounds, washAway, worstRatio } from '../../../tokens/hold-contrast';
import { absoluteInk } from '../../../tokens/ink';
import { onSurface, themeUnder } from '../../../tokens/page-around';
import { onGrounds } from '../../../tokens/palette-role';
import { accentFor, rem } from '../../../tokens/scales';
import type { Ground } from '../../../tokens/surface-theme';
import { filledGround, filledStops } from '../Button/Button.on-ground';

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
 * `paper` is how much of the paper the bar lays over what is under it.
 */
const seeThroughInk = (around: Theme, paper: number): string => {
  // What a filled Box paints is behind the bar as much as a gradient Card's stops are.
  const theme = onSurface(around);
  const { background, text } = theme.palette;
  return inkOverWash(text.primary, background.paper, pageGrounds(theme), paper, absoluteInk(theme), themeContrast(theme).text);
};

/** The share of the paper a glass bar lays over what is behind it. */
const glassPaper = (theme: Theme, glass: boolean): string => alpha(theme.palette.background.paper, glass ? 0.1 : 0.8);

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
    backgroundColor: glassPaper(theme, glass),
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

/**
 * The hover of an entry. MUI washes it with the primary colour; where the bar's ink no longer
 * reads over that wash, the wash is laid away from the ink, as a quiet Button's is.
 */
export const entryHover = (bar: Theme, ink: string): CSSObject => {
  const theme = onSurface(bar);
  const { text } = themeContrast(theme);
  const typed = { color: theme.palette.primary.main, share: theme.palette.action.hoverOpacity };
  const washed = pageGrounds(theme).map((ground) => blend(ground, typed.color, typed.share));
  if (worstRatio(ink, washed, text) >= text) return {};
  const { color, share } = washAway(ink, typed, theme, absoluteInk(theme));
  return { '@media (hover: hover)': { '&:hover': { '--variant-textBg': alpha(color, share) } } };
};

const isPaperBar = ({ variant, color, transparent }: MenubarStyleFlags): boolean =>
  color === 'neutral' && !transparent && variant !== 'glass' && variant !== 'gradient';

/** The theme the bar takes its own paint from: a bar of paper is a page of its own, any other stands on what is behind it. */
const barTheme = (around: Theme, flags: MenubarStyleFlags): Theme => (isPaperBar(flags) ? themeUnder(around) : onGrounds(around));

/** What the bar hands to what it holds: the colour it paints, the page on a bar of paper, or what is behind a transparent one. */
export const barGround = (around: Theme, flags: MenubarStyleFlags): { paper: boolean; fill?: string | Ground | null } => {
  const { variant, color, glass, gradient, transparent } = flags;
  if (isPaperBar(flags)) return { paper: true, fill: null };
  const theme = barTheme(around, flags);
  if (variant === 'glass') return { paper: false, fill: glassPaper(theme, glass) };
  // A wash around a transparent bar is still behind what it holds.
  if (transparent && variant !== 'gradient') return { paper: false, fill: around.washedOn ? undefined : null };
  const blended = variant === 'gradient' && gradient;
  const { from, hover, typed } = filledStops(theme, color === 'neutral' ? 'primary' : color, blended ? 'light' : undefined);
  return { paper: false, fill: blended ? { fills: [from, hover], typed } : { fills: [from], typed: [typed[0]] } };
};

/** The bar inside an `AppBar` that wears the same styles: a see-through paper is laid once, by the `AppBar`. */
export const innerBarStyles = (bar: CSSObject, variant: Variant): CSSObject =>
  variant === 'glass' ? { ...bar, backgroundColor: 'transparent', backdropFilter: 'none' } : bar;

export const barStyles = (around: Theme, flags: MenubarStyleFlags): CSSObject => {
  const { variant, size, color, glow, pulse, transparent } = flags;
  const theme = barTheme(around, flags);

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

import { alpha } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import type { MenubarProps } from './Menubar.types';
import { blend } from '../../../tokens/color';
import { DEFAULT_CONTRAST, themeContrast } from '../../../tokens/contrast';
import { fillUnderInk, holdContrast, holdsAt } from '../../../tokens/hold-contrast';
import { tintOf } from '../../../tokens/hover-fill';
import { absoluteInk } from '../../../tokens/ink';
import { accentFor, rem } from '../../../tokens/scales';
import { COLOR_VALUES } from '../../../tokens/vocabulary';
import { SOFT_GROUND_ALPHA } from '../../data-display/Chip/Chip.metrics';
import { filledGround, pageInksOn } from '../Button/Button.on-ground';

type Size = NonNullable<MenubarProps['size']>;
type Variant = NonNullable<MenubarProps['variant']>;
type Color = NonNullable<MenubarProps['color']>;

const SIZES: Record<Size, (theme: Theme) => CSSObject> = {
  xs: (theme) => ({ minHeight: rem(theme, 40), fontSize: rem(theme, 12), padding: theme.spacing(0.5, 1) }),
  sm: (theme) => ({ minHeight: rem(theme, 48), fontSize: rem(theme, 14), padding: theme.spacing(0.75, 1.5) }),
  md: (theme) => ({ minHeight: rem(theme, 56), fontSize: rem(theme, 16), padding: theme.spacing(1, 2) }),
  lg: (theme) => ({ minHeight: rem(theme, 64), fontSize: rem(theme, 18), padding: theme.spacing(1.25, 2.5) }),
  xl: (theme) => ({ minHeight: rem(theme, 72), fontSize: rem(theme, 20), padding: theme.spacing(1.5, 3) }),
};

export const sizeStyles = (theme: Theme, size: Size): CSSObject =>
  (SIZES[size] ?? SIZES.md)(theme);

/** `default` is not a palette entry — it means the paper surface and its text. */
const accentOf = (theme: Theme, color: Color) =>
  color === 'neutral' ? theme.palette.primary.main : accentFor(theme, color).main;

/**
 * The ink of a bar that shows the page through: `contrastText` is chosen for the
 * role's own fill, and white on a see-through bar read 1.00:1 on a light page.
 * `paper` is how much of the paper the bar lays over what is under it.
 */
const seeThroughInk = (theme: Theme, paper: number): string => {
  const { background, text } = theme.palette;
  const grounds = [background.default, background.paper].map((under) => blend(under, background.paper, paper));
  return holdContrast(text.primary, grounds, themeContrast(theme).text, absoluteInk(theme));
};

/**
 * Where a gradient bar starts, with room for a soft Chip's tint: stopped where the ink just makes a
 * declared 7, the start left 6.76 to a Chip that lays its own tint over it (FUT-8225). At the default
 * ratio the start is as it was.
 */
const roomForChips = (theme: Theme, from: string, ink: string): string => {
  const { text } = themeContrast(theme);
  if (text <= DEFAULT_CONTRAST.text) return from;
  const tints = COLOR_VALUES.map((color) => tintOf(accentFor(theme, color)));
  for (let ask = text; ask < text * 1.5; ask += 0.1) {
    const start = fillUnderInk(from, ink, absoluteInk(theme), ask);
    if (tints.every((tint) => holdsAt(blend(start, tint, SOFT_GROUND_ALPHA), ink, text))) return start;
  }
  return from;
};

const BAR = '.MuiToolbar-root';

/** A bar filled with a role. A menu is a portal, or its own paper. */
const onFill = (theme: Theme, color: Color, gradient = false) => {
  const ground = filledGround(theme, color, BAR, gradient ? 'light' : undefined);
  const { hover, ink } = ground;
  const from = gradient ? roomForChips(theme, ground.from, ink) : ground.from;
  // What sits on the bar is held on the start it is given.
  return from === ground.from ? ground : { from, hover, inks: { color: ink, ...pageInksOn(theme, { within: BAR, fills: [from, hover], ink, hover }) } };
};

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

export const barStyles = (theme: Theme, flags: MenubarStyleFlags): CSSObject => {
  const { variant, size, color, glow, pulse, transparent } = flags;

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

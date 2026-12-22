import { alpha } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import type { MenubarProps } from './Menubar.types';
import { blend } from '../../../tokens/color';
import { themeContrast } from '../../../tokens/contrast';
import { fillUnderInk, holdContrast } from '../../../tokens/hold-contrast';
import { absoluteInk } from '../../../tokens/ink';
import { filledPair } from '../../../tokens/hover-fill';
import { opaqueRole } from '../../../tokens/palette-role';
import { accentFor, rem } from '../../../tokens/scales';
import { oppositeAbsolute } from '../Button/Button.ripple';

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
 * A bar filled with a role, and the one ink of what sits on it, held as a filled chip's is.
 * A Button with no fill and no colour of its own writes in that ink too: its default one is
 * chosen for the page, and on a bar of its own colour it read 1.00. Hovered or pressed it is
 * filled with the role's `hover`, which holds the ink. A menu is a portal, or its own paper.
 */
const onFill = (theme: Theme, color: Color) => {
  const { main, light, ...role } = opaqueRole(theme, accentFor(theme, color));
  const { ink, hover } = filledPair({ main, ...role }, themeContrast(theme).text);
  const buttons: CSSObject = {
    color: 'inherit',
    borderColor: 'currentColor',
    backgroundColor: 'transparent',
    filter: 'none',
    '& [data-page-ink]': { color: 'inherit' },
    '&:hover, &:active, &.active': { backgroundColor: hover },
    '& .MuiTouchRipple-ripple': { color: oppositeAbsolute(theme, ink, hover) },
  };
  const quiet = '& .MuiButton-root[data-page-ink]:not(.Mui-disabled):not([aria-disabled="true"]):not(.MuiToolbar-root .MuiPaper-root *)';
  return { main, light, hover, ink: { color: ink, [quiet]: buttons } as CSSObject };
};

const colorStyles = (theme: Theme, color: Color, transparent: boolean): CSSObject => {
  if (transparent) return { backgroundColor: 'transparent', color: seeThroughInk(theme, 0) };
  if (color === 'neutral') return { backgroundColor: theme.palette.background.paper, color: theme.palette.text.primary };
  const { main, ink } = onFill(theme, color);
  return { backgroundColor: main, ...ink };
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
    const { main, light, hover, ink } = onFill(theme, color === 'neutral' ? 'primary' : color);
    const from = fillUnderInk(light, String(ink.color), absoluteInk(theme), themeContrast(theme).text);
    return { background: gradient ? `linear-gradient(135deg, ${from}, ${hover})` : main, ...ink };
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

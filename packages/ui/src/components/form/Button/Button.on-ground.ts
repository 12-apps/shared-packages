import { alpha } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { oppositeAbsolute } from './Button.ripple';
import { blend } from '../../../tokens/color';
import { themeContrast } from '../../../tokens/contrast';
import { holdContrast, inkOn, worstRatio } from '../../../tokens/hold-contrast';
import { tintOf, tintStep } from '../../../tokens/declared-role';
import { absoluteInk } from '../../../tokens/ink';
import { solidGround, solidRole, stopsOf } from '../../../tokens/palette-role';
import { accentFor } from '../../../tokens/scales';
import { COLOR_VALUES, type ColorValue } from '../../../tokens/vocabulary';
import { SOFT_GROUND_ALPHA, SOFT_HOVER_ALPHA } from '../../data-display/Chip/Chip.metrics';

/** A ground that is not the page's: what it paints at rest, its ink, and the fill of a hovered or pressed Button on it. */
interface Ground {
  /** The selector of the ground: a paper inside it is a page of its own, and its Buttons keep their ink. */
  within: string;
  fills: readonly string[];
  ink: string;
  hover: string;
}

/** `color` as typed where it reads on `grounds`, else its nearest shade that does, else the best there is. */
const shadeOn = (theme: Theme, color: ColorValue, grounds: readonly string[]) => {
  const min = themeContrast(theme).text;
  const shade = holdContrast(inkOn(tintOf(accentFor(theme, color)), grounds[0] ?? ''), grounds, min, absoluteInk(theme));
  return { color, shade, reads: worstRatio(shade, grounds, min) >= min };
};

/**
 * The same for the words of a ground: a `Text`, a `Link` and a soft Chip, whose `data-on-ground` states
 * their colour (`''` for none). What is inside a Button or a Chip is that one's; a soft Chip keeps its
 * tint, so its shade is held on the tint over the ground. The attribute comes last in each selector:
 * jsdom tests it first, and the rest cost a host's tests of a bar five times their run.
 */
const wordsOn = (theme: Theme, grounds: readonly string[], ink: string, outside: string): CSSObject => {
  const tinted = (tint: string) => grounds.flatMap((ground) => [SOFT_GROUND_ALPHA, SOFT_HOVER_ALPHA].map((share) => blend(ground, tint, share)));
  const own = `${outside}:not(.MuiButton-root *):not(.MuiChip-root *):not(.MuiBadge-badge *)`;
  const chip = (color: string): CSSObject => ({ '&, & .MuiChip-icon, & .MuiChip-deleteIcon': { color }, '&.Mui-focusVisible': { outlineColor: color } });
  return {
    [`& :not(.MuiButton-root)${outside}[data-page-ink=""], & :not(.MuiChip-root)${outside}[data-on-ground=""]`]: { color: 'inherit' },
    [`& .MuiChip-root${outside}[data-on-ground=""]`]: chip(ink),
    ...Object.fromEntries(
      COLOR_VALUES.flatMap((color) => {
        const { shade, reads } = shadeOn(theme, color, grounds);
        return [
          [`& :not(.MuiChip-root)${own}[data-on-ground="${color}"]`, { color: reads ? shade : ink }],
          [`& .MuiChip-root${outside}[data-on-ground="${color}"]`, chip(shadeOn(theme, color, tinted(tintOf(accentFor(theme, color)))).shade)],
        ];
      }),
    ),
  };
};

/** What a Button that its caller also paints yields to a ground: a colour the caller typed still wins over these. */
const YIELDED: Record<string, string> = { color: '--ground-ink', borderColor: '--ground-ink', border: '--ground-edge' };

/** `styles` with each page colour behind the ground's, for a Button with its own `className` or `sx`. */
export const yieldToGround = (styles: CSSObject, fill = '--ground-rest'): CSSObject =>
  Object.fromEntries(
    Object.entries(styles).map(([key, value]) => {
      if (typeof value === 'object' && value !== null) return [key, yieldToGround(value as CSSObject, '--ground-hover')];
      const name = key === 'backgroundColor' ? fill : YIELDED[key];
      return [key, name && value !== 'none' ? `var(${name}, ${String(value)})` : value];
    }),
  );

/** The share of paper a glass Button lays over its ground, at rest and hovered. */
const GLASS_WASH = [0.1, 0.2] as const;

/**
 * What the library writes with no fill under it (a quiet Button, and {@link wordsOn}), on a ground
 * that is not the page's, writes in an ink that reads there.
 *
 * Its own is held for the page: on a bar of its own colour it read 1.00, and on a bubble of the
 * other mode a theme that declares 7 moved it toward the bubble. A default Button takes the ground's
 * ink. A stated colour stays: as typed where it reads, else its nearest shade that makes the declared
 * ratio at rest and hovered, else the ground's ink. A disabled one keeps its grey.
 * A glass one keeps a wash at rest, of the absolute away from its own ink, so its label only gains by it.
 * One that its caller also paints (`data-own-paint`) gets the same colours to yield to.
 */
export const pageInksOn = (theme: Theme, { within, fills, ink, hover }: Ground): CSSObject => {
  const grounds = [...fills, hover];
  const inked = (color: string, seen = color): CSSObject => ({
    color,
    '& .MuiTouchRipple-ripple': { color: oppositeAbsolute(theme, seen, hover) },
  });
  const offered = (color: string): CSSObject => ({ '--ground-ink': color, '--ground-edge': `1px solid ${color}` });
  const stated = COLOR_VALUES.map((color) => shadeOn(theme, color, grounds)).filter(({ reads }) => reads);
  const glass = (label: string) => alpha(oppositeAbsolute(theme, label, hover), GLASS_WASH[0]);
  const live = `:not(.Mui-disabled):not([aria-disabled="true"]):not(${within} .MuiPaper-root *)`;
  return {
    ...wordsOn(theme, fills, ink, live),
    [`& .MuiButton-root[data-page-ink]${live}`]: {
      ...inked('inherit', ink),
      borderColor: 'currentColor',
      backgroundColor: 'transparent',
      filter: 'none',
      '&[data-glass]': { backgroundColor: glass(ink) },
      '&:hover, &:active, &.active': { backgroundColor: hover },
      ...Object.fromEntries(stated.map(({ color, shade }) => [`&[data-page-ink="${color}"]`, { ...inked(shade), '&[data-glass]:not(:hover):not(:active):not(.active)': { backgroundColor: glass(shade) } }])),
    },
    [`& .MuiButton-root[data-own-paint]${live}`]: {
      ...offered(ink),
      '--ground-rest': 'transparent',
      '--ground-hover': hover,
      '&[data-glass]': { '--ground-rest': glass(ink) },
      ...Object.fromEntries(stated.map(({ color, shade }) => [`&[data-own-paint="${color}"]`, { ...offered(shade), '&[data-glass]': { '--ground-rest': glass(shade) } }])),
    },
  };
};

/** The same in a tooltip's bubble, only where it is of the other mode than the page: light ink on a light page, or dark on dark. */
export const pageInksInBubble = (theme: Theme, fill: string, ink: string): CSSObject => {
  const { text, background, action } = theme.palette;
  if (oppositeAbsolute(theme, ink, fill) === oppositeAbsolute(theme, text.primary, background.paper)) return {};
  return pageInksOn(theme, { within: '.MuiTooltip-tooltip', fills: [fill], ink, hover: blend(fill, ink, action.hoverOpacity) });
};

interface FilledStops {
  from: string;
  hover: string;
  ink: string;
  /** `from` and `hover` as the host typed them. */
  typed: readonly [string, string];
}

/** The two fills of {@link filledGround} and the one ink on both. */
export const filledStops = (theme: Theme, color: ColorValue, gradient?: 'main' | 'light'): FilledStops => {
  const role = accentFor(theme, color);
  const { main, light, hover: end, contrastText } = (gradient ? solidRole : solidGround)(theme, role);
  const typed = [gradient === 'light' ? tintStep(role, 'light') : tintOf(role), tintStep(role, 'dark')] as const;
  const ends = gradient === 'light' ? stopsOf(theme, [light, end], contrastText, absoluteInk(theme), typed) : { ink: contrastText, fills: [main, end] };
  const [from = main, hover = end] = ends.fills;
  return { from, hover, ink: ends.ink, typed };
};

/**
 * A ground filled with a role, held as a filled chip's is: what it paints, or where its `gradient`
 * starts, the `hover` it ends on, and the one ink of what sits on it. From `light` the two ends are
 * held together.
 */
export const filledGround = (theme: Theme, color: ColorValue, within: string, gradient?: 'main' | 'light'): FilledStops & { inks: CSSObject } => {
  const { from, hover, ink, typed } = filledStops(theme, color, gradient);
  return { from, hover, ink, typed, inks: { color: ink, ...pageInksOn(theme, { within, fills: gradient ? [from, hover] : [from], ink, hover }) } };
};

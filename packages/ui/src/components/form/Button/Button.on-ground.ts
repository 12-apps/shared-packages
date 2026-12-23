import { alpha } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { oppositeAbsolute } from './Button.ripple';
import { blend } from '../../../tokens/color';
import { themeContrast } from '../../../tokens/contrast';
import { holdContrast, inkOn, pageGrounds, worstRatio } from '../../../tokens/hold-contrast';
import { tintOf } from '../../../tokens/declared-role';
import { absoluteInk } from '../../../tokens/ink';
import { heldStops } from '../../../tokens/pair';
import { solidRole } from '../../../tokens/palette-role';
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

interface FilledGround {
  from: string;
  hover: string;
  ink: string;
  inks: CSSObject;
}

/**
 * A ground filled with a role, held as a filled chip's is: what it paints, or where its `gradient`
 * starts, the `hover` it ends on, and the one ink of what sits on it. From `light` the two ends are
 * held together.
 */
export const filledGround = (theme: Theme, color: ColorValue, within: string, gradient?: 'main' | 'light'): FilledGround => {
  const { main, light, hover: end, contrastText } = solidRole(theme, accentFor(theme, color));
  const ends =
    gradient === 'light'
      ? heldStops([light, end], contrastText, pageGrounds(theme), themeContrast(theme), theme.palette.common)
      : { ink: contrastText, fills: [main, end] };
  const [ink, [from = main, hover = end]] = [ends.ink, ends.fills];
  return { from, hover, ink, inks: { color: ink, ...pageInksOn(theme, { within, fills: gradient ? [from, hover] : [from], ink, hover }) } };
};

/**
 * What a gradient Card gives the Buttons whose page colours sank into it: every outline, whose border
 * steps for the page alone, every glass one, and a danger with no fill (at a declared 7 its red went
 * into a dark Card). A solid, and a ghost or text of another role, keep the page's ink.
 * An outline's hovered wash is of the other mode, so it only adds contrast. A glass one keeps its own
 * washes of paper, and its ink is held on them. A `Text` inside takes the Button's ink.
 */
export const statedOnGradient = (theme: Theme, stops: readonly string[]): CSSObject => {
  // A see-through stop is judged as it shows on the paper under the Card.
  const { paper } = theme.palette.background;
  const shown = stops.map((stop) => inkOn(stop, paper));
  const washed = shown.flatMap((stop) => GLASS_WASH.map((share) => blend(stop, paper, share)));
  const live = ':not(.Mui-disabled):not([aria-disabled="true"]):not(& .MuiPaper-root *)';
  const inked = (color: string): CSSObject => ({ color, borderColor: 'currentColor', '& [data-page-ink=""], & [data-on-ground=""]': { color: 'inherit' } });
  const rulesOf = (color: ColorValue, stated: string): Array<[string, CSSObject]> => {
    const { shade } = shadeOn(theme, color, shown);
    const onGlass = shadeOn(theme, color, washed).shade;
    const hover = alpha(oppositeAbsolute(theme, shade, shown[0] ?? shade), theme.palette.action.hoverOpacity);
    const quiet = color === 'danger' ? '& .MuiButton-root:not([data-glass])' : '& .MuiButton-outlined:not([data-glass])';
    return [
      [`${quiet}[data-page-ink="${stated}"]${live}`, { ...inked(shade), backgroundColor: 'transparent', '&:hover, &:active, &.active': { backgroundColor: hover } }],
      [`${quiet}[data-own-paint="${stated}"]${live}`, { '--ground-ink': shade, '--ground-edge': `1px solid ${shade}`, '--ground-hover': hover }],
      [`& .MuiButton-root[data-glass][data-page-ink="${stated}"]${live}`, inked(onGlass)],
      [`& .MuiButton-root[data-glass][data-own-paint="${stated}"]${live}`, { '--ground-ink': onGlass, '--ground-edge': `1px solid ${onGlass}` }],
    ];
  };
  // A Button that states no colour is a primary one.
  return Object.fromEntries([...rulesOf('primary', ''), ...COLOR_VALUES.flatMap((color) => rulesOf(color, color))]);
};

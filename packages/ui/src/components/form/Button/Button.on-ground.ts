import type { CSSObject, Theme } from '@mui/material/styles/index.js';

import { oppositeAbsolute } from './Button.ripple';
import { blend } from '../../../tokens/color';
import { themeContrast } from '../../../tokens/contrast';
import { holdContrast, worstRatio } from '../../../tokens/hold-contrast';
import { tintOf } from '../../../tokens/hover-fill';
import { absoluteInk } from '../../../tokens/ink';
import { accentFor } from '../../../tokens/scales';
import { COLOR_VALUES } from '../../../tokens/vocabulary';

/** A ground that is not the page's: what it paints at rest, its ink, and the fill of a hovered or pressed Button on it. */
interface Ground {
  /** The selector of the ground: a paper inside it is a page of its own, and its Buttons keep their ink. */
  within: string;
  fills: readonly string[];
  ink: string;
  hover: string;
}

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

/**
 * A Button with no fill, on a ground that is not the page's, writes in an ink that reads there.
 *
 * Its own is held for the page: on a bar of its own colour it read 1.00, and on a bubble of the
 * other mode a theme that declares 7 moved it toward the bubble. A default Button takes the ground's
 * ink. A stated colour stays: as typed where it reads, else its nearest shade that makes the declared
 * ratio at rest and hovered, else the ground's ink. A disabled one keeps its grey.
 * One that its caller also paints (`data-own-paint`) gets the same colours to yield to.
 */
export const quietButtonsOn = (theme: Theme, { within, fills, ink, hover }: Ground): CSSObject => {
  const grounds = [...fills, hover];
  const min = themeContrast(theme).text;
  const inked = (color: string, seen = color): CSSObject => ({
    color,
    '& .MuiTouchRipple-ripple': { color: oppositeAbsolute(theme, seen, hover) },
  });
  const offered = (color: string): CSSObject => ({ '--ground-ink': color, '--ground-edge': `1px solid ${color}` });
  const stated = COLOR_VALUES.map((color) => {
    const shade = holdContrast(tintOf(accentFor(theme, color)), grounds, min, absoluteInk(theme));
    return { color, shade, reads: worstRatio(shade, grounds, min) >= min };
  }).filter(({ reads }) => reads);
  const live = `:not(.Mui-disabled):not([aria-disabled="true"]):not(${within} .MuiPaper-root *)`;
  return {
    [`& .MuiButton-root[data-page-ink]${live}`]: {
      ...inked('inherit', ink),
      borderColor: 'currentColor',
      backgroundColor: 'transparent',
      filter: 'none',
      '& [data-page-ink]': { color: 'inherit' },
      '&:hover, &:active, &.active': { backgroundColor: hover },
      ...Object.fromEntries(stated.map(({ color, shade }) => [`&[data-page-ink="${color}"]`, inked(shade)])),
    },
    [`& .MuiButton-root[data-own-paint]${live}`]: {
      ...offered(ink),
      '--ground-rest': 'transparent',
      '--ground-hover': hover,
      '& [data-page-ink]': { color: 'inherit' },
      ...Object.fromEntries(stated.map(({ color, shade }) => [`&[data-own-paint="${color}"]`, offered(shade)])),
    },
  };
};

/** The same in a tooltip's bubble, only where it is of the other mode than the page: light ink on a light page, or dark on dark. */
export const quietButtonsInBubble = (theme: Theme, fill: string, ink: string): CSSObject => {
  const { text, background, action } = theme.palette;
  if (oppositeAbsolute(theme, ink, fill) === oppositeAbsolute(theme, text.primary, background.paper)) return {};
  return quietButtonsOn(theme, { within: '.MuiTooltip-tooltip', fills: [fill], ink, hover: blend(fill, ink, action.hoverOpacity) });
};

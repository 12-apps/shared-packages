import type { CSSObject, SxProps, Theme } from '@mui/material/styles/index.js';

import { blend } from '../../../tokens/color';
import { themeContrast } from '../../../tokens/contrast';
import { holdContrast } from '../../../tokens/hold-contrast';
import { absoluteInk } from '../../../tokens/ink';
import { rem, sxRem } from '../../../tokens/relative';

import type { SettingsNavStatus, SettingsRailBreakpoint } from './SettingsLayout.types';

/** Fixed width of the left navigation rail once it has its own column (300 design px). */
export const railWidth = (theme: Theme): string => rem(theme, 300);

/** Width of the rail drawn as a card (`railVariant="card"`, 200 design px). */
export const railCardWidth = (theme: Theme): string => rem(theme, 200);

/** The wash of `primary.main` under the open section, and its deeper hovered step on the rail. */
export const OPEN_WASH = { rest: 0.12, hover: 0.18 } as const;

/**
 * The open section's ink on its own wash. It is the darker step of the primary
 * in light mode and the lighter one at night (FUT-6400), held at the theme's
 * `contrast.text` on every wash it is read on, over the page and over the
 * paper: the wash is `primary.main`'s, and a theme that moves `main` to hold
 * its label moves the wash nearer to this ink (FUT-8028). An ink that already
 * holds is returned as given.
 */
export function openInk(theme: Theme, washes: readonly number[]): string {
  const { primary, background, mode } = theme.palette;
  const grounds = washes.flatMap((wash) => [background.default, background.paper].map((page) => blend(page, primary.main, wash)));
  return holdContrast(mode === 'dark' ? primary.light : primary.dark, grounds, themeContrast(theme).text, absoluteInk(theme));
}

/** Visually hidden, still read aloud — for text a marker's colour cannot carry. */
export const SR_ONLY_SX: SxProps<Theme> = {
  position: 'absolute',
  width: sxRem(1),
  height: sxRem(1),
  padding: 0,
  margin: sxRem(-1),
  overflow: 'hidden',
  clip: 'rect(0, 0, 0, 0)',
  whiteSpace: 'nowrap',
  border: 0,
};

/**
 * The media query for "the rail has its own column".
 *
 * `theme.breakpoints.up` takes a NUMBER as happily as a name, which is why
 * `railBreakpoint` accepts one: a settings area whose structural switch is at
 * 1024px has no MUI breakpoint to name (the default `lg` is 1200), and rounding
 * the design to the nearest named breakpoint moves 176px of behaviour to keep a
 * string tidy.
 */
export function atLeastRail(theme: Theme, breakpoint: SettingsRailBreakpoint): string {
  return theme.breakpoints.up(breakpoint);
}

/**
 * A `display` pair across that query: `narrow` below it, `wide` at and above.
 *
 * Everything that changes shape between the two navigation modes goes through
 * this, so "which width am I?" is answered once, in CSS, for every part at
 * once — rather than by each part asking a media query in JavaScript and
 * answering slightly differently.
 */
export function displayAcrossRail(
  theme: Theme,
  breakpoint: SettingsRailBreakpoint,
  narrow: string,
  wide: string,
): CSSObject {
  return { display: narrow, [atLeastRail(theme, breakpoint)]: { display: wide } };
}

/** Minimum touch target, in px. Held down to 320px-wide phones, deliberately. */
export const TOUCH_TARGET = 44;

/**
 * Palette role per situation.
 *
 * Returned as theme keys rather than hex so a marker follows the host's theme —
 * and so light and dark do not need two copies of this table.
 */
export const STATUS_COLOR: Record<Exclude<SettingsNavStatus, 'locked'>, string> = {
  ok: 'success.main',
  off: 'text.disabled',
  // The ring's colour, not a fill: `new` is drawn hollow, in the host's brand.
  new: 'primary.main',
  attention: 'warning.main',
};

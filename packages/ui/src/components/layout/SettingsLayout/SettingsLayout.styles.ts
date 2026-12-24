import type { CSSObject, SxProps, Theme } from '@mui/material/styles/index.js';

import { rem, sxRem } from '../../../tokens/relative';
import { tintOf } from '../../../tokens/declared-role';
import { surfaceAround } from '../../../tokens/page-around';
import { inkOnPrimaryWash } from '../../../tokens/wash-ink';

import { RAIL } from './SettingsLayout.metrics';
import type { SettingsNavStatus, SettingsRailBreakpoint } from './SettingsLayout.types';

/** Fixed width of the left navigation rail once it has its own column (300 design px). */
export const railWidth = (theme: Theme): string => rem(theme, RAIL.width);

/** Width of the rail drawn as a card (`railVariant="card"`, 200 design px). */
export const railCardWidth = (theme: Theme): string => rem(theme, RAIL.cardWidth);

/**
 * The open section's ink on its own wash: the darker step of the primary in
 * light mode and the lighter one at night (FUT-6400), held on every wash it is
 * read on ({@link inkOnPrimaryWash}), over the painted surface around where there is one.
 */
export function openInk(theme: Theme, washes: readonly number[]): string {
  const { primary, mode } = theme.palette;
  const around = surfaceAround(theme);
  return inkOnPrimaryWash(around ? { ...theme, heldOn: around.grounds } : theme, mode === 'dark' ? primary.light : primary.dark, washes.map((wash) => [wash]), tintOf(primary));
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

export { TOUCH_TARGET } from './SettingsLayout.metrics';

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

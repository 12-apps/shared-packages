/**
 * THE COLOUR A CHART SERIES IS DRAWN IN (FUT-8028), one calculation for the web, native and a printed page.
 */
import { inFormOf } from './color';
import { resolveContrast } from './contrast.core';
import { tintOf, type DeclaredRole } from './declared-role';
import { holdContrast, pageGrounds } from './hold-contrast';
import { ABSOLUTE_INK } from './ink.core';
import { surfaceAround } from './page-around';
import { markInk, themeEnds, type SolidTheme } from './palette-role';

/**
 * `role` as a series: the brand as the host typed it, stepped only as far as a mark has to go to make the theme's
 * `nonText` on what it is drawn on. A bar, a line or a slice carries no label of its own, so the fill a button moved
 * to for its label is not its colour. `grounds` is a paper the theme does not know (a printed page); without it the
 * series stands on the theme's page and paper, or on the painted surface around the chart.
 */
export function seriesInk(theme: SolidTheme, role: { main: string; declared?: DeclaredRole }, grounds?: readonly string[]): string {
  const typed = tintOf(role);
  if (!grounds && surfaceAround(theme)) return markInk(theme, typed);
  const { nonText } = resolveContrast(theme.contrast);
  return inFormOf(typed, holdContrast(typed, grounds ?? pageGrounds(theme), nonText, { ...ABSOLUTE_INK, ...themeEnds(theme) }));
}

/**
 * The heat map's colours, chosen for CONTRAST in the theme they are drawn in
 * (FUT-4063). A tint is flattened onto the card's ground, and the ink is the
 * first candidate that reads on it at the number the theme declares — the role's own dark shade in a
 * light theme, its light shade in a dark one, then the theme's contrast
 * text, then black or white — so a host palette or night mode never leaves a figure unreadable. Both
 * renderers call it: it reads only what their two themes share.
 */
import { inkOnData, readableInk, tintOver } from '../../../tokens/ink-among';
import type { InkTheme } from '../../../tokens/ink-for';
import { contrastText, DARK_TEXT_PRIMARY } from '../../../tokens/ink-over';
import { statedMark } from '../../../tokens/words-on-fill';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import type { HeatMapTone } from './HeatMap.base';

export { readableInk, tintOver };

/** A role's ink candidate for the theme's mode: its dark shade on light, its light shade on dark. */
export function roleInk(theme: RendererTheme, role: 'warning' | 'info'): string {
  const palette = theme.palette[role];
  return theme.palette.mode === 'dark' ? palette.light : palette.dark;
}

/**
 * The ink of a figure on `ground`, a fill of the data: the first of `inks` that reads there, then the theme's own
 * contrast text, then the product's soft black, then black or white.
 */
export const figureInk = (theme: RendererTheme, ground: string, inks: readonly string[] = []): string =>
  inkOnData(theme, ground, [...inks, theme.palette.getContrastText?.(ground) ?? contrastText(ground), DARK_TEXT_PRIMARY]);

const TINTS: Record<Exclude<HeatMapTone, 'empty'>, { role: 'warning' | 'info'; amount: number }> = {
  'above-strong': { role: 'warning', amount: 0.45 },
  above: { role: 'warning', amount: 0.22 },
  'below-strong': { role: 'info', amount: 0.24 },
  below: { role: 'info', amount: 0.1 },
};

/**
 * One tone's fill and ink. Roles only: above is `warning` (amber), at or under
 * is `info`, never `primary` (a red brand would paint good cells as faults);
 * no figure is the disabled surface with the secondary ink.
 */
export function heatMapToneColors(tone: HeatMapTone, theme: RendererTheme): { backgroundColor: string; color: string } {
  if (tone === 'empty') {
    const backgroundColor = tintOver(theme, theme.palette.action.disabledBackground, 1);
    return { backgroundColor, color: figureInk(theme, backgroundColor, [theme.palette.text.secondary]) };
  }
  const { role, amount } = TINTS[tone];
  const backgroundColor = tintOver(theme, theme.palette[role].main, amount);
  return { backgroundColor, color: figureInk(theme, backgroundColor, [roleInk(theme, role)]) };
}

/** An unmeasured cell's ring, drawn on the ground of a cell with no figure. */
export const unmeasuredRing = (theme: RendererTheme): string =>
  inkOnData(theme, heatMapToneColors('empty', theme).backgroundColor, [theme.palette.text.secondary], 'nonText');

/** The same ring round the legend's swatch, where it stands on what lies around the legend. */
export const legendRing = (theme: InkTheme & { palette: { text: { secondary: string } } }): string =>
  statedMark(theme, theme.palette.text.secondary);

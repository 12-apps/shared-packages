/**
 * The heat map's colours, chosen for CONTRAST in the theme they are drawn in
 * (FUT-4063). A tint is flattened onto the card's ground, and the ink is the
 * first candidate that reads at 4.5:1 on it — the role's own dark shade in a
 * light theme, its light shade in a dark one, then the palette's contrast text
 * — so a host palette or night mode never leaves a figure unreadable. Both
 * renderers call it: it reads only what their two themes share.
 */
import { readableInk, tintOver } from '../../../tokens/ink-among';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import type { HeatMapTone } from './HeatMap.base';

export { readableInk, tintOver };

/** A role's ink candidate for the theme's mode: its dark shade on light, its light shade on dark. */
export function roleInk(theme: RendererTheme, role: 'warning' | 'info'): string {
  const palette = theme.palette[role];
  return theme.palette.mode === 'dark' ? palette.light : palette.dark;
}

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
    return { backgroundColor, color: readableInk(theme, backgroundColor, [theme.palette.text.secondary]) };
  }
  const { role, amount } = TINTS[tone];
  const backgroundColor = tintOver(theme, theme.palette[role].main, amount);
  return { backgroundColor, color: readableInk(theme, backgroundColor, [roleInk(theme, role)]) };
}

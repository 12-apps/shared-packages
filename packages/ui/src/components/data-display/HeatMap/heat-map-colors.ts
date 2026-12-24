/**
 * The heat map's colours, chosen for CONTRAST in the theme they are drawn in
 * (FUT-4063). A tint is flattened onto the card's ground, and the ink is the
 * first candidate that reads at the theme's `contrast.text` on it — the role's own dark shade in a
 * light theme, its light shade in a dark one, then the palette's contrast text
 * — so a host palette or night mode never leaves a figure unreadable. Both
 * renderers call it: it reads only what their two themes share.
 */
import { blend, decomposeColor } from '../../../tokens/color';
import { resolveContrast } from '../../../tokens/contrast.core';
import { tintOf } from '../../../tokens/declared-role';
import { worstRatio } from '../../../tokens/hold-contrast';
import { contrastText } from '../../../tokens/ink-over';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import type { HeatMapTone } from './HeatMap.base';

/** A colour's own opacity, 1 when it states none. */
function opacityOf(color: string): number {
  const { type, values } = decomposeColor(color);
  return type.endsWith('a') ? (values[3] ?? 1) : 1;
}

/** A colour as it shows over `ground`: its own alpha (if any) flattened. */
function flatten(color: string, ground: string): string {
  return blend(ground, color, opacityOf(color));
}

/**
 * `color` washed over the theme's card ground at `amount` (times its own
 * alpha), as one opaque colour — what the reader actually sees.
 */
export function tintOver(theme: RendererTheme, color: string, amount: number): string {
  const ground = flatten(theme.palette.background.paper, theme.palette.background.default);
  return blend(ground, color, amount * opacityOf(color));
}

/**
 * The first ink that reads at `minimum` on `background`; when
 * none does, the one that reads best. The palette's own contrast text is
 * always the last candidate, so there is always an answer.
 */
export function readableInk(
  theme: RendererTheme,
  background: string,
  candidates: readonly string[],
  /** The contrast to reach: the theme's `text`; LARGE text (a KPI figure) passes its `large`. */
  minimum = resolveContrast(theme.contrast).text,
): string {
  const last = theme.palette.getContrastText?.(background) ?? contrastText(background, resolveContrast(theme.contrast).large);
  const inks = [...candidates, last];
  const scored = inks.map((ink) => ({ ink, ratio: worstRatio(ink, [background], minimum) }));
  const passing = scored.find((entry) => entry.ratio >= minimum);
  if (passing) return passing.ink;
  return scored.reduce((best, entry) => (entry.ratio > best.ratio ? entry : best)).ink;
}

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
  const backgroundColor = tintOver(theme, tintOf(theme.palette[role]), amount);
  return { backgroundColor, color: readableInk(theme, backgroundColor, [roleInk(theme, role)]) };
}

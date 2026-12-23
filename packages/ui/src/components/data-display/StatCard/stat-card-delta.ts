/**
 * What a delta means and says, for both renderers: its tone, the tone's ink
 * and the sentence a screen reader hears.
 */
import type { StatCardDelta, StatCardDeltaDirection, StatCardDeltaTone } from './StatCard.base';
import { darken, lighten } from '../../../tokens/color';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import { readableInk, roleInk, tintOver } from '../HeatMap/heat-map-colors';

/** How each direction reads to a screen reader when no `ariaLabel` is given. */
const DIRECTION_WORD: Record<StatCardDeltaDirection, string> = {
  up: 'Increase of',
  down: 'Decrease of',
  neutral: 'Change of',
};

/** A direction's natural tone, used when the caller doesn't override it. */
const IMPLIED_TONE: Record<StatCardDeltaDirection, StatCardDeltaTone> = {
  up: 'positive',
  down: 'negative',
  neutral: 'neutral',
};

/**
 * A fall's ink (FUT-145): the WARNING role, never `error`. Red beside green on a
 * staff screen reads as a failure, and a figure that moved the wrong way has
 * not failed. The role's own shade for the mode where it reads at the theme's `contrast.text` on the
 * card, else a deeper step of it, else the palette's contrast text; the arrow
 * beside it carries the direction either way, so colour is never the only signal.
 */
function statCardFallInk(theme: RendererTheme): string {
  const ground = tintOver(theme, theme.palette.warning.main, 0);
  const shade = roleInk(theme, 'warning');
  const deeper = theme.palette.mode === 'dark' ? lighten(shade, 0.3) : darken(shade, 0.25);
  return readableInk(theme, ground, [shade, deeper]);
}

/** The tone a delta is drawn in: the caller's, else its direction's own. */
export function deltaTone(delta: StatCardDelta): StatCardDeltaTone {
  return delta.tone ?? IMPLIED_TONE[delta.direction];
}

/** Resolve a tone to its semantic palette colour (never a hardcoded hex). */
export function deltaToneColor(tone: StatCardDeltaTone, theme: RendererTheme): string {
  if (tone === 'positive') return theme.palette.success.main;
  if (tone === 'negative') return statCardFallInk(theme);
  return theme.palette.text.secondary;
}

/** The screen-reader sentence for a delta: caller override, else generated. */
export function deltaAriaLabel(delta: StatCardDelta): string {
  if (delta.ariaLabel) return delta.ariaLabel;
  const suffix = delta.label ? ` ${delta.label}` : '';
  return `${DIRECTION_WORD[delta.direction]} ${delta.value}${suffix}`;
}

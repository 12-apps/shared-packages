/**
 * What a delta means and says, for both renderers: its tone, the tone's ink
 * and the sentence a screen reader hears.
 */
import type { StatCardDelta, StatCardDeltaDirection, StatCardDeltaTone } from './StatCard.base';
import type { RendererTheme } from '../../../tokens/renderer-theme';
import { backOnPage } from '../../../tokens/page-around';
import { roleWord } from '../../../tokens/role-paint';
import { withStepInk } from '../../../tokens/role-step';
import { mutedHere } from '../../../tokens/words-on-fill';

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
 * not failed. The role as a word, or its own step for the mode where the theme
 * solved none; the arrow beside it carries the direction either way, so colour
 * is never the only signal.
 */
const statCardFallInk = (theme: RendererTheme): string => roleWord(withStepInk(theme, theme.palette.warning));

/** The tone a delta is drawn in: the caller's, else its direction's own. */
export function deltaTone(delta: StatCardDelta): StatCardDeltaTone {
  return delta.tone ?? IMPLIED_TONE[delta.direction];
}

/** Resolve a tone to its semantic palette colour (never a hardcoded hex). */
export function deltaToneColor(tone: StatCardDeltaTone, theme: RendererTheme): string {
  if (tone === 'positive') return roleWord(theme.palette.success);
  if (tone === 'negative') return statCardFallInk(theme);
  return mutedHere(backOnPage(theme));
}

/** The screen-reader sentence for a delta: caller override, else generated. */
export function deltaAriaLabel(delta: StatCardDelta): string {
  if (delta.ariaLabel) return delta.ariaLabel;
  const suffix = delta.label ? ` ${delta.label}` : '';
  return `${DIRECTION_WORD[delta.direction]} ${delta.value}${suffix}`;
}

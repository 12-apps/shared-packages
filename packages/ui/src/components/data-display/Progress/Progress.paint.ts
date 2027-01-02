import { isReadable } from '../../../tokens/color';
import { resolveContrast } from '../../../tokens/contrast.core';
import { worstRatio } from '../../../tokens/hold-contrast';
import { groundsUnder, type InkLayer } from '../../../tokens/ink-for';
import { maybeOver, type PaintedRole } from '../../../tokens/role-paint';
import { layersHere, markHere, statedMark } from '../../../tokens/words-on-fill';

type InkTheme = Parameters<typeof statedMark>[0];

/**
 * `held`, or `own` where `held` shows less than it on what lies around or on the `track`, and under the theme's `nonText`:
 * between two grounds that no shade shows on both, neither is given up for the other.
 */
const neverLess = (theme: InkTheme, own: string, held: string, track: InkLayer): string => {
  if (held === own || !isReadable(own)) return held;
  const { nonText } = resolveContrast(theme.contrast);
  const shows = (ink: string, ground: string): number => worstRatio(ink, [ground], nonText);
  const isLess = (ground: string): boolean => shows(held, ground) < Math.min(nonText, shows(own, ground));
  return groundsUnder(theme, [...layersHere(theme), track]).some(isLess) ? own : held;
};

/** The arc of a dial: the role, held at the theme's `nonText` on what lies around, the page included, and on its `track` where it has one. */
export const arcPaint = (theme: InkTheme, role: PaintedRole, track = 'transparent'): string => {
  const under = maybeOver(track);
  return neverLess(theme, role.main, markHere(theme, role, [under]), under);
};

/** Holds each colour of a bar that fills by itself on what lies around it and on the `track` it runs in. */
export const heldOnTrack = (theme: InkTheme, track: string) => {
  const under = maybeOver(track);
  return (ink: string): string => neverLess(theme, ink, statedMark(theme, ink, [under]), under);
};

import { ABSOLUTE_INK } from './absolute-ink.core';
import { resolveContrast } from './contrast.core';
import { glassOf } from './glass';
import { absoluteAway, worstRatio } from './hold-contrast';
import { groundsUnder } from './ink-for';
import type { GroundedTheme } from './page-grounds.core';
import type { RendererTheme } from './renderer-theme';
import { maybeOver, type PaintedRole } from './role-paint';
import { layersHere, markHere, statedWord } from './words-on-fill';

/**
 * `wash`, or where no shade of `ink` reads over it on the fill of a `Box`, a slab of black or white laid instead, whichever is
 * away from the word, at `share`.
 */
export const slabUnder = (theme: RendererTheme & GroundedTheme, ink: string, wash: string, share: number): string => {
  const on = [...layersHere(theme), wash];
  const word = statedWord(theme, ink, [wash]);
  const { text } = resolveContrast(theme.contrast);
  return on.length === 1 || worstRatio(word, groundsUnder(theme, on), text) >= text ? wash : glassOf({ color: absoluteAway(word, ABSOLUTE_INK), share });
};

/**
 * The mark of `role` for a line round a part on `paper` of its own, which always has that paper on one side and what is around
 * the part on the other: the shade held on both, or the one held around it where that one shows better on the worse side.
 */
export const markBetween = (theme: RendererTheme, role: PaintedRole, paper: string): string => {
  const [around, both] = [markHere(theme, role), markHere(theme, role, [maybeOver(paper)])];
  const shows = (line: string): number => worstRatio(line, [paper, ...groundsUnder(theme, layersHere(theme))], 1);
  return shows(both) > shows(around) ? both : around;
};

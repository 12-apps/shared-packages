import { ABSOLUTE_INK } from './absolute-ink.core';
import { alpha } from './color';
import { resolveContrast } from './contrast.core';
import { seenOver, worstRatio } from './hold-contrast';
import type { InkTheme } from './ink-for';

/**
 * A sheen of `strength` swept over `fills` and under `words`: the theme's white, or black where the words would not read
 * under white at the number the theme declares. A fill under light words gives them room only by turning darker.
 * The black is the pure one: a brand's own may be lighter than a fill.
 */
export const sheenUnder = (theme: InkTheme & { palette: { common: { white: string } } }, words: string, fills: readonly string[], strength: number): string => {
  const { text } = resolveContrast(theme.contrast);
  const white = alpha(theme.palette.common.white, strength);
  return worstRatio(words, seenOver([white], fills), text) >= text ? white : alpha(ABSOLUTE_INK.black, strength);
};

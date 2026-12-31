import { alpha, blend, isReadable } from './color';
import { resolveContrast } from './contrast.core';
import { inkOn, laidOver, worstRatio } from './hold-contrast';
import { cardSurfaces, type InkTheme } from './ink-for';
import type { RendererTheme } from './renderer-theme';

/** How far one step takes the mark back toward the page. */
const STEP = 0.02;

/**
 * THE QUIET MARK THAT LIES ON THE PAGE: a hatch, a rail (FUT-8238).
 *
 * `action.disabled` is held as a mark on every plain surface of the theme, by
 * night the lifted paper of a Card among them. The page is the darkest of them,
 * so there the mark is stronger than a mark has to be, and whatever is painted
 * over it (the hours on a break's stripes, a slider's fill on its rail) reads
 * lower. A mark painted on the page only is taken back toward the page, as far
 * as it still reads there at what the palette holds it at on its worst surface,
 * and never under the theme's `nonText`. By day the page is that worst surface,
 * so the mark is the palette's own.
 */
export function markOnPage(theme: RendererTheme & InkTheme): string {
  const { action, background } = theme.palette;
  const page = background.default;
  if (!isReadable(page) || !isReadable(action.disabled)) return action.disabled;
  const typed = inkOn(action.disabled, page);
  const floor = Math.max(resolveContrast(theme.contrast).nonText, worstRatio(typed, cardSurfaces(theme), 1));
  let mark = action.disabled;
  for (let share = STEP; share < 1; share += STEP) {
    const next = blend(typed, page, share);
    if (worstRatio(next, [page], 1) < floor) break;
    mark = next;
  }
  return mark;
}

/**
 * The mark laid at `share` under a `fill` that runs along it (a slider's rail under its track): the quiet one of
 * {@link markOnPage} where the fill reads better over it, else the palette's own. A fill darker than the rail by
 * night stands out by the rail's light, so its rail stays.
 */
export function markUnder(theme: RendererTheme & InkTheme, fill: string, share: number): string {
  const { action, background } = theme.palette;
  const quiet = markOnPage(theme);
  const reads = (mark: string): number => worstRatio(fill, [laidOver(background.default, inkOn(mark, background.default), share)], 1);
  return alpha(reads(quiet) > reads(action.disabled) ? quiet : action.disabled, share);
}

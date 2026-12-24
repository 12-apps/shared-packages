import { alpha } from './color';
import { resolveContrast } from './contrast.core';
import { absoluteOver, type Absolutes, losesOn, type MovedGrounds, worstRatio } from './hold-contrast';
import { ABSOLUTE_INK } from './ink.core';
import { pageAround, surfaceAround } from './page-around';
import { type SolidTheme, themeEnds } from './palette-role';

interface Shown {
  nonText: number;
  ends: Absolutes;
  /** What the page draws there, where the surface handed the mark another colour. */
  typed?: string;
}

/**
 * A see-through mark (a divider, a row's hover, a skeleton) on grounds that moved: as typed, or the faintest of its
 * own colour, else of the end that reads there, that shows on them as it did on the typed ones (FUT-8028).
 */
export const handedMark = (mark: string, moved: MovedGrounds, { nonText, ends, typed = mark }: Shown): string => {
  if (typed === mark && !losesOn(mark, moved, nonText)) return mark;
  const wanted = moved.typedOn.map((ground) => Math.min(nonText, worstRatio(typed, [ground], nonText)));
  const end = absoluteOver(moved.grounds, ends);
  const steps = [mark, end].flatMap((color) => Array.from({ length: 100 }, (_, i) => alpha(color, (i + 1) / 100)));
  return [mark, ...steps].find((step) => moved.grounds.every((ground, i) => worstRatio(step, [ground], nonText) >= (wanted[i] ?? 1))) ?? end;
};

/** {@link handedMark} on the surface around: the see-through mark a part draws from the palette, as typed where the page is what lies there. */
export const faintInk = <T extends SolidTheme & { pageTheme?: T }>(theme: T, draw: (palette: T['palette']) => string): string => {
  const moved = surfaceAround(theme);
  const mark = draw(theme.palette);
  if (!moved) return mark;
  const ends = { ...ABSOLUTE_INK, ...themeEnds(theme) };
  return handedMark(mark, moved, { nonText: resolveContrast(theme.contrast).nonText, ends, typed: draw((pageAround(theme) ?? theme).palette) });
};

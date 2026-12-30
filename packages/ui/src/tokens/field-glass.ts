import { ABSOLUTE_INK } from './absolute-ink.core';
import { resolveContrast } from './contrast.core';
import { glassOf } from './glass';
import { worstRatio } from './hold-contrast';
import type { InkTheme } from './ink-for';
import { fillOf, groundPainted, numberPainted } from './painted-ground';
import { remember } from './remember';

type GlassTheme = InkTheme & { palette: { background: { paper: string } } };

const papers = remember<string>(20);

/**
 * THE PAPER A GLASS FIELD LETS A FILL THROUGH (FUT-8240): the theme's own, laid at each of `shares` in the states of the field.
 *
 * A field's label stands half on the fill of the `Box` around and half on the glass over it. The paper can take the glass
 * so far from a middle fill that no ink reads on both halves. The fill is painted as typed, so there the glass gives way:
 * it is of the absolute that leaves an ink its number. Where none does it is the one that leaves the best ink the most, and
 * never one that takes the value lower in any state than the theme's paper does. One paper serves every state,
 * so a field does not turn from dark to light as it is focused. On the page, and wherever an ink reads, it is the theme's.
 */
export const glassPaper = (theme: GlassTheme, shares: readonly number[]): string => {
  const { paper } = theme.palette.background;
  if (!fillOf(theme)) return paper;
  return papers(shares.join(), () => {
    const inks = [ABSOLUTE_INK.white, ABSOLUTE_INK.black];
    const readsOver = (color: string): { color: string; halves: number; value: readonly number[] } => {
      const tints = shares.map((share) => glassOf({ color, share }));
      const min = resolveContrast(theme.contrast)[numberPainted(theme, [tints])];
      const least = (ink: string, grounds: readonly string[]): number => worstRatio(ink, grounds, min) / min;
      const glass = groundPainted(theme, [tints]);
      const halves = Math.max(...inks.map((ink) => least(ink, [...groundPainted(theme), ...glass])));
      const word = least(ABSOLUTE_INK.white, glass) > least(ABSOLUTE_INK.black, glass) ? ABSOLUTE_INK.white : ABSOLUTE_INK.black;
      return { color, halves, value: tints.map((tint) => least(word, groundPainted(theme, [tint]))) };
    };
    const own = readsOver(paper);
    const choices = [own, ...inks.map(readsOver)];
    const better = (best: typeof own, next: typeof own): typeof own =>
      next.halves > best.halves && next.value.every((reads, state) => reads >= Math.min(1, own.value[state] ?? 0)) ? next : best;
    return (choices.find(({ halves }) => halves >= 1) ?? choices.reduce(better)).color;
  }, theme);
};

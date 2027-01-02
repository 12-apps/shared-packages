/**
 * THE FIRST INK OF A LIST THAT READS ON A GROUND ONLY THE DATA KNOWS (FUT-8227).
 *
 * A cell of a heat map takes its ground from a value and offers a few inks for it. The formula, the laying of a
 * see-through colour and the choice are the tokens' own; this file only says in which order they are asked. Both
 * renderers call it: it reads only what their two themes share.
 */
import { ABSOLUTE_INK } from './absolute-ink.core';
import { blend, decomposeColor, getContrastRatio, isReadable } from './color';
import { type ContrastLevel, resolveContrast, type UiContrastOptions } from './contrast.core';
import { absoluteAway, absoluteOver, firstHeld, inkOn } from './hold-contrast';
import { contrastText, DARK_TEXT_PRIMARY } from './ink-over';
import type { RendererTheme } from './renderer-theme';

/**
 * `color` washed over the theme's card ground at `amount` (times its own
 * alpha), as one opaque colour — what the reader actually sees.
 */
export function tintOver(theme: RendererTheme, color: string, amount: number): string {
  const ground = inkOn(theme.palette.background.paper, theme.palette.background.default);
  return blend(ground, color, amount * (decomposeColor(color).values[3] ?? 1));
}

/**
 * The first ink that reads at `minimum` on `background`; when none does, the
 * one that reads best. The palette's own contrast text is always the last
 * candidate, so there is always an answer.
 */
export function readableInk(
  theme: RendererTheme,
  background: string,
  candidates: readonly string[],
  /** The contrast to reach: WCAG AA's 4.5:1 for body text, 3:1 for LARGE text (a KPI figure). */
  minimum = resolveContrast().text,
): string {
  const last = theme.palette.getContrastText?.(background) ?? contrastText(background);
  const inks = [...candidates, last];
  const ratio = (index: number, ink = inks[index] ?? last): number => getContrastRatio(blend(background, ink, decomposeColor(ink).values[3] ?? 1), background);
  return inks[firstHeld([...inks.keys()], ratio, minimum, 0)] ?? last;
}

/** A theme that may declare its contrast: MUI's and `UiTheme` both do. */
type DataTheme = RendererTheme & { contrast?: UiContrastOptions };

/**
 * The first of `inks` that reads on `ground`, a colour the data brings, at the number the theme declares; else black or
 * white, whichever reads better there. On a ground no ratio can be read from it is the first of them, or white.
 */
export function inkOnData(theme: DataTheme, ground: string, inks: readonly string[], as: ContrastLevel = 'text'): string {
  if (!isReadable(ground)) return inks[0] ?? ABSOLUTE_INK.white;
  const best = absoluteOver([ground], ABSOLUTE_INK);
  return readableInk(theme, ground, [...inks, best, absoluteAway(best, ABSOLUTE_INK)], resolveContrast(theme.contrast)[as]);
}

/**
 * The ink of a figure on `ground`, a fill of the data: the first of `inks` that reads there, then the theme's own
 * contrast text, then the product's soft black, then black or white.
 */
export const figureInk = (theme: DataTheme, ground: string, inks: readonly string[] = []): string =>
  inkOnData(theme, ground, isReadable(ground) ? [...inks, theme.palette.getContrastText?.(ground) ?? contrastText(ground), DARK_TEXT_PRIMARY] : inks);

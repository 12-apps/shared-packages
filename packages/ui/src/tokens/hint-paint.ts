import { ABSOLUTE_INK } from './absolute-ink.core';
import { shareOf } from './color';
import { resolveContrast } from './contrast.core';
import { worstRatio } from './hold-contrast';
import { inkOnData } from './ink-among';
import type { InkTheme } from './ink-for';
import { neutralTones } from './neutral-tones';
import { groundPainted, type Paints } from './painted-ground';
import type { RendererTheme } from './renderer-theme';

/** How much of its grey MUI's tooltip keeps. */
const HINT_SHARE = 0.92;

/**
 * The bubble a drawing explains one of its parts in, over what lies around it and what the drawing `paints` there: MUI's own,
 * white on a grey that lets a little through, wherever white makes the theme's number on it. Elsewhere no ink does better on
 * that grey, and the bubble is the library's dark one, whole, in the ink that reads there.
 */
export const hintPaint = (theme: InkTheme & RendererTheme, paints: Paints = []): { backgroundColor: string; color: string } => {
  const { strong, inverseSurface } = neutralTones(theme);
  const { text } = resolveContrast(theme.contrast);
  const own = { backgroundColor: shareOf(strong, HINT_SHARE), color: ABSOLUTE_INK.white };
  const seen = [...groundPainted(theme, [own.backgroundColor]), ...groundPainted(theme, [...paints, own.backgroundColor])];
  return worstRatio(own.color, seen, text) >= text ? own : { backgroundColor: inverseSurface, color: inkOnData(theme, inverseSurface, []) };
};

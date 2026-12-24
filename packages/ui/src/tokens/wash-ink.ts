import type { Theme } from '@mui/material/styles/index.js';

import { themeContrast } from './contrast';
import { absoluteInk } from './ink';
import { onGrounds } from './palette-role';
import { inkOnWashes } from './wash-ink.core';

/**
 * `ink` held at the theme's `contrast.text` on every wash of `primary.main` it
 * is read on, over the page and over the paper, or over
 * the grounds the theme states (FUT-8028). `tint` is what the
 * wash is painted from, where it is not `main`: a theme that moves `main` to
 * hold its label moves such a wash nearer to an ink that did not move. An ink
 * that already holds is returned as given; a see-through one that does not is held in the colour it shows on the paper.
 *
 * Each entry of `washes` is one ground: the alphas painted one over the other,
 * the lowest first. They are blended layer by layer, as the screen paints them:
 * one alpha that adds them up rounds once and reads up to 0.05 high.
 */
export function inkOnPrimaryWash(theme: Theme, ink: string, washes: readonly (readonly number[])[], tint = theme.palette.primary.main): string {
  const { text } = themeContrast(theme);
  const page = { page: onGrounds(theme), paper: theme.palette.background.paper, text, ends: absoluteInk(theme) };
  return inkOnWashes(page, ink, washes, tint);
}

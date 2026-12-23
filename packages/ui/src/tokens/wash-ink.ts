import type { Theme } from '@mui/material/styles/index.js';

import { blend } from './color';
import { themeContrast } from './contrast';
import { holdContrast, inkOn, pageGrounds, worstRatio } from './hold-contrast';
import { absoluteInk } from './ink';
import { onGrounds } from './palette-role';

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
  const behind = pageGrounds(onGrounds(theme));
  const grounds = washes.flatMap((layers) =>
    behind.map((page) => layers.reduce((ground, alpha) => blend(ground, tint, alpha), page)),
  );
  const { text } = themeContrast(theme);
  const shown = worstRatio(ink, grounds, text) >= text ? ink : inkOn(ink, theme.palette.background.paper);
  return holdContrast(shown, grounds, text, absoluteInk(theme));
}

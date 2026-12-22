import type { Theme } from '@mui/material/styles/index.js';

import { blend } from './color';
import { themeContrast } from './contrast';
import { holdContrast } from './hold-contrast';
import { absoluteInk } from './ink';

/**
 * `ink` held at the theme's `contrast.text` on every wash of `primary.main` it
 * is read on, over the page and over the paper (FUT-8028). `tint` is what the
 * wash is painted from, where it is not `main`: a theme that moves `main` to
 * hold its label moves such a wash nearer to an ink that did not move. An ink
 * that already holds is returned as given.
 *
 * Each entry of `washes` is one ground: the alphas painted one over the other,
 * the lowest first. They are blended layer by layer, as the screen paints them:
 * one alpha that adds them up rounds once and reads up to 0.05 high.
 */
export function inkOnPrimaryWash(theme: Theme, ink: string, washes: readonly (readonly number[])[], tint = theme.palette.primary.main): string {
  const { background } = theme.palette;
  const grounds = washes.flatMap((layers) =>
    [background.default, background.paper].map((page) => layers.reduce((ground, alpha) => blend(ground, tint, alpha), page)),
  );
  return holdContrast(ink, grounds, themeContrast(theme).text, absoluteInk(theme));
}

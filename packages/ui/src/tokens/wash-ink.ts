import type { Theme } from '@mui/material/styles/index.js';

import { blend } from './color';
import { themeContrast } from './contrast';
import { holdContrast } from './hold-contrast';
import { tintOf } from './hover-fill';
import { absoluteInk } from './ink';

/**
 * `ink` held at the theme's `contrast.text` on every wash of `primary.main` it
 * is read on, over the page and over the paper (FUT-8028). The wash is
 * `main`'s, so a theme that moves `main` to hold its label also moves the wash
 * nearer to an ink that did not move. An ink that already holds is returned as given.
 *
 * Each entry of `washes` is one ground: the alphas painted one over the other,
 * the lowest first. They are blended layer by layer, as the screen paints them:
 * one alpha that adds them up rounds once and reads up to 0.05 high.
 */
export function inkOnPrimaryWash(theme: Theme, ink: string, washes: readonly (readonly number[])[]): string {
  const { primary, background } = theme.palette;
  const grounds = washes.flatMap((layers) =>
    [background.default, background.paper].map((page) => layers.reduce((ground, alpha) => blend(ground, tintOf(primary), alpha), page)),
  );
  return holdContrast(ink, grounds, themeContrast(theme).text, absoluteInk(theme));
}

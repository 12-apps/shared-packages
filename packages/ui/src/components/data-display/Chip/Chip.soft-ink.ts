import { SOFT_GROUND_ALPHA, SOFT_HOVER_ALPHA } from './Chip.metrics';
import { blend } from '../../../tokens/color';
import { holdContrast } from '../../../tokens/hold-contrast';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';

/**
 * A soft chip's ink, held at the theme's `contrast.text` on its own tint over
 * the page and over the paper, at rest and hovered (FUT-8028). The tint is `main`'s and the ink is
 * `dark` or `light`: a theme that declares 7 moves `main`, so the tint came
 * nearer to an ink that had not moved. An ink that already holds is returned as given.
 */
export const softInk = (ink: string, main: string, page: { default: string; paper: string }, min: number): string => {
  const grounds = [SOFT_GROUND_ALPHA, SOFT_HOVER_ALPHA].flatMap((alpha) => [page.default, page.paper].map((ground) => blend(ground, main, alpha)));
  return holdContrast(ink, grounds, min, ABSOLUTE_INK);
};

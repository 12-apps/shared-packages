import { SOFT_GROUND_ALPHA, SOFT_HOVER_ALPHA } from './Chip.metrics';
import { blend } from '../../../tokens/color';
import { DEFAULT_CONTRAST } from '../../../tokens/contrast.core';
import { holdContrast } from '../../../tokens/hold-contrast';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';

/**
 * A soft chip's ink, held at the theme's `contrast.text` on its own tint over
 * the page and over the paper (FUT-8028). The tint is `main`'s and the ink is
 * `dark` or `light`: a theme that declares 7 moves `main`, so the tint came
 * nearer to an ink that had not moved. An ink that already holds is returned as given.
 *
 * A theme that asks for more than the default has the ink held on the hovered
 * tint too. At the default it is not: warning and danger read 4.37 and 4.00
 * hovered in light, as before, and moving them is FUT-7182's.
 */
export const softInk = (ink: string, main: string, page: { default: string; paper: string }, min: number): string => {
  const tints = min > DEFAULT_CONTRAST.text ? [SOFT_GROUND_ALPHA, SOFT_HOVER_ALPHA] : [SOFT_GROUND_ALPHA];
  const grounds = tints.flatMap((alpha) => [page.default, page.paper].map((ground) => blend(ground, main, alpha)));
  return holdContrast(ink, grounds, min, ABSOLUTE_INK);
};

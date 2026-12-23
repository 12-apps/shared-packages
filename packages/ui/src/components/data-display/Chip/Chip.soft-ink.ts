import { SOFT_GROUND_ALPHA, SOFT_HOVER_ALPHA } from './Chip.metrics';
import { alpha, blend } from '../../../tokens/color';
import { resolveContrast, type UiContrastOptions } from '../../../tokens/contrast.core';
import { type GroundedTheme, holdContrast, pageGrounds, softOnGrounds } from '../../../tokens/hold-contrast';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';

const SHARES = [SOFT_GROUND_ALPHA, SOFT_HOVER_ALPHA] as const;

export interface SoftPair {
  ink: string;
  rest: string;
  hover: string;
}

/**
 * A soft chip: the tint of `tint` at rest and hovered, and its ink held at the theme's
 * `contrast.text` on both over each ground of its theme (FUT-8028). The ink is `dark` or `light`:
 * a theme that declares 7 moves `main`, so the tint came nearer to an ink that had not moved. An
 * ink that already holds is returned as given. On a gradient Card the tint gives way to a wash
 * that leaves the label its number.
 */
export const softPair = (theme: GroundedTheme & { contrast?: UiContrastOptions }, step: string, tint: string): SoftPair => {
  const { text } = resolveContrast(theme.contrast);
  if (theme.grounds) {
    const { ink, washes } = softOnGrounds(step, tint, SHARES, theme.grounds, text, ABSOLUTE_INK);
    const [rest = '', hover = ''] = washes.map(({ color, share }) => alpha(color, share));
    return { ink, rest, hover };
  }
  const under = SHARES.flatMap((share) => pageGrounds(theme).map((ground) => blend(ground, tint, share)));
  return { ink: holdContrast(step, under, text, ABSOLUTE_INK), rest: alpha(tint, SOFT_GROUND_ALPHA), hover: alpha(tint, SOFT_HOVER_ALPHA) };
};

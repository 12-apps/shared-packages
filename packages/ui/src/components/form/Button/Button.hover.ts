import { darken, lighten } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';

import { getContrastRatio } from '../../../tokens/color';
import { absoluteInk } from '../../../tokens/ink';

/** WCAG 2.1 AA for normal-size text: what a label needs from the fill under it. */
const LABEL_MIN_CONTRAST = 4.5;
const HOVER_STEP = 0.04;

/**
 * THE SOLID HOVER FILL, KEPT UNDER ITS OWN LABEL AT AA (FUT-6356).
 *
 * The hover used to paint `palette.dark` whatever the label was. That token is
 * a border and a gradient end, never chosen to sit under text: in a dark theme
 * the ink is dark and `dark` is the DARKER step, so the label fell from 6.97:1
 * at rest to 3.83:1 hovered (every InlineConfirm verb, in night mode).
 *
 * The shift is kept: `palette.dark` is used as is when it already holds AA,
 * and otherwise stepped towards the side that separates it from the label (up
 * for a dark label, down for a light one) until it does. The first passing
 * step is taken, so the fill still moves away from `main` by as much as AA lets
 * it. A fill that cannot reach AA at all (the ink is the culprit) is returned
 * at the farthest step rather than throwing inside a style function.
 */
export const solidHoverFill = (
  theme: Theme,
  palette: { dark: string },
  ink: string,
): string => {
  const measure = (fill: string): number => {
    try {
      return getContrastRatio(ink, fill);
    } catch {
      return LABEL_MIN_CONTRAST;
    }
  };
  if (measure(palette.dark) >= LABEL_MIN_CONTRAST) return palette.dark;
  const { white, black } = absoluteInk(theme);
  const towardsLight = measure(white) > measure(black);
  let fill = palette.dark;
  for (let amount = HOVER_STEP; amount <= 1 + 1e-9; amount += HOVER_STEP) {
    fill = towardsLight ? lighten(palette.dark, amount) : darken(palette.dark, amount);
    if (measure(fill) >= LABEL_MIN_CONTRAST) return fill;
  }
  return fill;
};

import type { Theme } from '@mui/material/styles/index.js';

import { themeHoverFill } from '../../../tokens/contrast';
import { inkPair } from '../../../tokens/ink';
import { stepFills, stepInkOver } from '../../../tokens/step-tones';

/** The circle's fill and digit ink, at rest and under the pointer. */
export function circlePaint(theme: Theme, lit: boolean) {
  const { primary, text } = theme.palette;
  const fills = lit ? { idle: primary.main, hover: themeHoverFill(theme, primary) } : stepFills(theme);
  const ink = lit ? primary.contrastText : text.primary;
  const inkOn = (fill: string) => stepInkOver(theme, fill, ink, inkPair(theme));
  return {
    rest: { backgroundColor: fills.idle, color: lit ? ink : inkOn(fills.idle) },
    hover: { backgroundColor: fills.hover, color: lit ? ink : inkOn(fills.hover) },
  };
}

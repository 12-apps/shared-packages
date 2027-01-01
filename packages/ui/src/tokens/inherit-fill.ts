import type { Theme } from '@mui/material/styles/index.js';

import { NEUTRAL_RAMP } from './absolute-ink.core';

/** MUI's `A100` where a hand-made theme leaves it out. */
const LIT_BY_DAY = '#f5f5f5';

/**
 * The grey MUI paints a contained `inherit` button with, which no role names: a step of the theme's
 * own ramp, and the next one under a pointer that hovers. What is written on it is calculated on it.
 */
export const inheritFill = ({ palette: { grey, mode } }: Theme, hovered: boolean): string => {
  if (mode === 'dark') return hovered ? (grey[700] ?? NEUTRAL_RAMP[700]) : (grey[800] ?? NEUTRAL_RAMP[800]);
  return hovered ? (grey.A100 ?? LIT_BY_DAY) : (grey[300] ?? NEUTRAL_RAMP[300]);
};

import type { Theme } from '@mui/material/styles/index.js';

import { ABSOLUTE_INK, NEUTRAL_RAMP } from './absolute-ink.core';
import { isReadable } from './color';
import { resolveContrast } from './contrast.core';
import { fillUnderInk } from './held-pair';

/** MUI's `A100` where a hand-made theme leaves it out. */
const LIT_BY_DAY = '#f5f5f5';

/**
 * The grey MUI paints a contained `inherit` button with, which no role names: a step of the theme's
 * own ramp, and the next one under a pointer that hovers. What is written on it is calculated on it, and
 * MUI writes its label in the page's own ink: a step that ink cannot read on at the theme's number moves
 * to the nearest shade where it does.
 */
export const inheritFill = ({ palette: { grey, mode, text }, contrast }: Theme, hovered: boolean): string => {
  const [rest, lit] = mode === 'dark' ? [grey[800] ?? NEUTRAL_RAMP[800], grey[700] ?? NEUTRAL_RAMP[700]] : [grey[300] ?? NEUTRAL_RAMP[300], grey.A100 ?? LIT_BY_DAY];
  const step = hovered ? lit : rest;
  return isReadable(step) && isReadable(text.primary) ? fillUnderInk(step, text.primary, ABSOLUTE_INK, resolveContrast(contrast).text) : step;
};

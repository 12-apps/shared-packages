import type { Theme } from '@mui/material/styles/index.js';

import { SHIMMER } from './Badge.metrics';
import { type BadgeColours, stopsOf } from './Badge.paint';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import { alpha } from '../../../tokens/color';
import { resolveContrast } from '../../../tokens/contrast.core';
import { seenOver, worstRatio } from '../../../tokens/hold-contrast';
import { sheen } from '../../../tokens/ink';

/** The colours a badge is filled with where `wash` lies over them. */
export const underSheen = (colours: BadgeColours, wash: string): string[] => seenOver([wash], stopsOf(colours));

/**
 * What a shimmer sweeps over the fill, at its peak: white, or black where the words would not read under white at the number
 * the theme declares. A fill under light words gives them room only by turning darker.
 * The black is the pure one: a brand's own may be lighter than a fill.
 */
export const sheenOf = (theme: Theme, colours: BadgeColours): string => {
  const { text } = resolveContrast(theme.contrast);
  const white = sheen(theme, SHIMMER.alpha);
  return worstRatio(colours.words, underSheen(colours, white), text) >= text ? white : alpha(ABSOLUTE_INK.black, SHIMMER.alpha);
};

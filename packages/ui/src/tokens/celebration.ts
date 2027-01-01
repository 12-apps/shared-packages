import { ABSOLUTE_INK } from './absolute-ink.core';
import { resolveContrast, type UiContrastOptions } from './contrast.core';
import { holdContrast } from './hold-contrast';
import { nearestHeld } from './ink-for';
import { inkOver, LIGHT_TEXT_PRIMARY } from './ink-over';

/**
 * A celebration's ends and the one ink of the label on them: the product's ink that reads best on both, and each end as the
 * product typed it, or the nearest shade that ink reads on at the number the theme declares.
 */
export const celebrationPaint = (theme: { contrast?: UiContrastOptions }, stops: readonly string[]): { ink: string; fills: readonly string[] } => {
  const { text } = resolveContrast(theme.contrast);
  const ink = nearestHeld(inkOver(stops, LIGHT_TEXT_PRIMARY), stops, text);
  return { ink, fills: stops.map((stop) => holdContrast(stop, [ink], text, ABSOLUTE_INK)) };
};

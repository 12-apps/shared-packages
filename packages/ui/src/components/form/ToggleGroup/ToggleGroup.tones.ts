import { decomposeColor, recomposeColor } from '../../../tokens/color';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';

/**
 * The `field` tone's two colours, as plain strings over the palette both
 * renderers have — so the web and native draw the same line and ground.
 */
interface TonePalette {
  mode: 'light' | 'dark';
  divider: string;
  text: { disabled: string };
  background: { paper: string };
}

/** `a` moved `t` (0–1) of the way to `b`, channel by channel, opaque (alpha is not read). */
export function mixOpaque(a: string, b: string, t: number): string {
  const from = decomposeColor(a).values;
  const to = decomposeColor(b).values;
  const at = (index: number): number => Math.round(from[index]! + (to[index]! - from[index]!) * t);
  return recomposeColor({ type: 'rgb', values: [at(0), at(1), at(2)] });
}

/** The field hairline (#C4CCC2 by day on the house palette): a third of the way from the divider to the disabled ink. */
export const fieldLineOf = (palette: TonePalette): string => mixOpaque(palette.divider, palette.text.disabled, 0.37);

/** A field's own ground: white by day, the paper surface by night. */
export const fieldGroundOf = (palette: TonePalette): string =>
  palette.mode === 'dark' ? palette.background.paper : ABSOLUTE_INK.white;

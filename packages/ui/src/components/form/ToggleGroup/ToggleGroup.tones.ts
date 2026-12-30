import { decomposeColor, mix, recomposeColor } from '../../../tokens/color';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';

/**
 * The `field` tone's two colours, as plain strings over the palette both
 * renderers have — so the web and native draw the same line and ground.
 */
interface TonePalette {
  mode: 'light' | 'dark';
  divider: string;
  text: { primary: string; disabled: string };
  background: { paper: string };
}

/** `a` moved `t` (0–1) of the way to `b`, channel by channel, opaque (alpha is not read). */
export function mixOpaque(a: string, b: string, t: number): string {
  const from = decomposeColor(a).values;
  const to = decomposeColor(b).values;
  const at = (index: number): number => Math.round(from[index]! + (to[index]! - from[index]!) * t);
  return recomposeColor({ type: 'rgb', values: [at(0), at(1), at(2)] });
}

/**
 * The field hairline (#C4CCC2 by day on the house palette): a third of the way from the divider to the disabled ink.
 * Alpha included (`mix`): both are translucent on MUI's default palette, and `mixOpaque`, which reads only rgb, drew
 * the line solid black by day and white by night there (FUT-6981). An opaque palette gets the same line as before.
 */
export const fieldLineOf = (palette: TonePalette): string => mix(palette.divider, palette.text.disabled, 0.37);

/** A field's own ground: white by day, the paper surface by night. */
export const fieldGroundOf = (palette: TonePalette): string =>
  palette.mode === 'dark' ? palette.background.paper : ABSOLUTE_INK.white;

/**
 * A disabled field-tone part (FUT-3830, sp#1277 B1): a greyed ground and a
 * muted ink that still reads at 4.5:1 or better, and the chosen part a darker
 * grey with the full ink, so a disabled control among disabled fields reads
 * disabled without losing which option is chosen. Opaque, for both renderers.
 */
export function fieldDisabledOf(palette: TonePalette): { ground: string; ink: string; chosenGround: string; chosenInk: string } {
  const field = fieldGroundOf(palette);
  const ground = mixOpaque(field, palette.text.primary, 0.06);
  const chosenGround = mixOpaque(field, palette.text.primary, 0.18);
  return {
    ground,
    ink: mixOpaque(ground, palette.text.primary, 0.7),
    chosenGround,
    chosenInk: mixOpaque(chosenGround, palette.text.primary, 1),
  };
}

/**
 * A disabled surface-tone part: the paper ground with the theme's
 * `text.disabled` ink, and the chosen part the primary ink on the
 * `action.disabledBackground` grey. `action.disabled` is an icon tint, not a
 * text ink. The colours are the theme's own, alpha included, passed through
 * unmixed. How far they clear depends on the theme: in a host theme that holds
 * `text.disabled` at AA on paper they clear 4.5:1 (one adopter's: 4.54:1 by
 * day, 4.69:1 by night; the chosen part 11.2:1 and 8.4:1). In this
 * library's default light theme `text.disabled` on white is 2.68:1, up from
 * 1.88:1 for `action.disabled`; by night 5.28:1. The chosen part, the one place
 * that says which choice is kept, reads at full ink on its grey (FUT-6799).
 */
export function surfaceDisabledOf(palette: {
  text: { primary: string; disabled: string };
  background: { paper: string };
  action: { disabledBackground: string };
}): { ground: string; ink: string; chosenGround: string; chosenInk: string } {
  return {
    ground: palette.background.paper,
    ink: palette.text.disabled,
    chosenGround: palette.action.disabledBackground,
    chosenInk: palette.text.primary,
  };
}

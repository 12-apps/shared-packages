import type { FillRole } from './brand-fill';
import { alpha } from './color';
import type { ContrastLevel } from './contrast.core';
import { tintOf } from './declared-role';
import { type Glass, glassOf } from './glass';
import { inkFor, type InkLayer, type InkTheme } from './ink-for';
import { controlFill, fillAround, isAsTyped, paintedBy, type PartPaint } from './page-around';

/** The number a word on a fill painted `painted` is held at: a brand's own colour has its label at the theme's number for a brand. */
export const numberOn = (palette: InkTheme['palette'], painted: string): ContrastLevel => {
  const { primary, secondary } = palette as { primary?: FillRole; secondary?: FillRole };
  return [primary, secondary].some((brand) => brand !== undefined && [brand.main, tintOf(brand)].includes(painted)) ? 'brand' : 'text';
};

/** The two inks a plain word is written in. */
type WordInk = 'primary' | 'secondary';

/** `ink` for a plain word inside a filled `Box`: itself where it reads on the fill (under the see-through `wash` a part paints there, as one colour or as a {@link Glass}), else the nearest one that does. Anywhere else it is `ink`. */
export const heldOnFill = (theme: InkTheme, ink: string, wash?: string | Glass): string => {
  const fill = isAsTyped(theme) && fillAround(theme);
  return fill ? inkFor(theme, { ink, on: wash === undefined ? [fill] : [fill, typeof wash === 'string' ? wash : glassOf(wash)], as: theme.paintedOn?.as }) : ink;
};

/** `wash` with a layer that is not painted (`transparent`, which has no colour to read) written as one: the ground shows through it whole. */
const drawn = (ink: string, wash: InkLayer): InkLayer => [wash].flat().map((layer) => (layer === 'transparent' ? alpha(ink, 0) : layer));

/**
 * `ink` for the label of a control that paints nothing under it, or a see-through `wash`, on a filled `Box` or a gradient
 * Card: itself where it makes the theme's number for text there, else the nearest one that does. Anywhere else, `onPage`.
 */
export const labelHere = (theme: InkTheme, ink: string, wash?: InkLayer, onPage = ink): string => {
  const fill = isAsTyped(theme) && controlFill(theme);
  return fill ? inkFor(theme, { ink, on: [fill, ...(theme.washes ?? []), ...(wash === undefined ? [] : [drawn(ink, wash)])] }) : onPage;
};

/**
 * The ink of a word a part writes straight on what lies around it (a label, a caption), held on the fill of the `Box`
 * around ({@link heldOnFill}). The `Box` hands every ink down as the theme typed it, so a part with a ground of its own
 * reads `palette.text` and keeps its words; only one that paints nothing, or a see-through `wash`, asks here.
 */
export const wordHere = (theme: InkTheme & { palette: { text: { primary: string; secondary: string } } }, ink: WordInk, wash?: string | Glass): string =>
  heldOnFill(theme, theme.palette.text[ink], wash);

/** The ink of the words that name none, inside a part that paints `paint`: they inherit the one held on what lies around it. Nothing where the part changes no ground. */
export const wordInside = <T extends Parameters<typeof wordHere>[0] & Parameters<typeof paintedBy>[0]>(theme: T, paint: PartPaint): string | undefined => {
  const inside = paintedBy(theme, paint);
  return inside === theme ? undefined : wordHere(inside, 'primary');
};

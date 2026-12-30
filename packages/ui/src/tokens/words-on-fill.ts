import type { FillRole } from './brand-fill';
import type { UiContrast } from './contrast.core';
import { tintOf } from './declared-role';
import { type Glass, glassOf } from './glass';
import { inkOn } from './hold-contrast';
import { inkFor, type InkTheme } from './ink-for';
import { fillAround, isAsTyped, paintedBy, type PartPaint } from './page-around';

/** The number a word on a fill painted `painted` is held at: a brand's own colour has its label at the theme's number for a brand. */
export const numberOn = (palette: InkTheme['palette'], painted: string): keyof UiContrast => {
  const { primary, secondary } = palette as { primary?: FillRole; secondary?: FillRole };
  return [primary, secondary].some((brand) => brand !== undefined && [brand.main, tintOf(brand)].includes(painted)) ? 'brand' : 'text';
};

/** The two inks a plain word is written in. */
type WordInk = 'primary' | 'secondary';

/** `ink` for a plain word inside a filled `Box`: itself where it reads on the fill (under the see-through `wash` a part paints there, as one colour or as a {@link Glass}), else the nearest one that does. Anywhere else it is `ink`. */
export const heldOnFill = (theme: InkTheme, ink: string, wash?: string | Glass, as: keyof UiContrast | undefined = theme.paintedOn?.as): string => {
  const fill = isAsTyped(theme) && fillAround(theme);
  return fill ? inkFor(theme, { ink, on: wash === undefined ? [fill] : [fill, typeof wash === 'string' ? wash : glassOf(wash)], as }) : ink;
};

/**
 * The line that shows where a part ends inside a filled `Box`, where nothing it paints there stands out from the fill at the
 * theme's `nonText` number: neither its `ground` nor, where it is `bordered` in `ink`, that border. It is `ink`, or the
 * nearest shade of it that reads against the fill. Nothing where no filled `Box` lies around.
 */
export const edgeOnFill = (theme: InkTheme, ink: string, ground: string, bordered: boolean): string | undefined => {
  const seen = (color: string): string => heldOnFill(theme, color, undefined, 'nonText');
  const own = inkOn(ground, fillAround(theme)?.[0] ?? ground);
  // A see-through ink is seen over the part's own ground, beside the fill.
  const line = inkOn(ink, own);
  const edge = seen(line);
  return seen(own) === own || (bordered && edge === line) ? undefined : edge;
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

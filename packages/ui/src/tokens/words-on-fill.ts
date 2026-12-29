import type { FillRole } from './brand-fill';
import type { UiContrast } from './contrast.core';
import { tintOf } from './declared-role';
import { type Glass, glassOf } from './glass';
import { inkFor, type InkRequest, type InkTheme } from './ink-for';
import { fillAround, isAsTyped } from './page-around';

/** The number a word on a fill painted `painted` is held at: a brand's own colour has its label at the theme's number for a brand. */
export const numberOn = (palette: InkTheme['palette'], painted: string): keyof UiContrast => {
  const { primary, secondary } = palette as { primary?: FillRole; secondary?: FillRole };
  return [primary, secondary].some((brand) => brand !== undefined && [brand.main, tintOf(brand)].includes(painted)) ? 'brand' : 'text';
};

/** The two inks a plain word is written in. */
type WordInk = 'primary' | 'secondary';

interface WordPalette {
  text: Record<WordInk, string>;
}

/** `ink` for a plain word inside a filled `Box`: itself where it reads on the fill (under the see-through `wash` a part paints there, as one colour or as a {@link Glass}), else the nearest one that does. On a gradient Card the body ink is the Card's own. Anywhere else it is `ink`. */
export const heldOnFill = (theme: InkTheme, ink: string, wash?: string | Glass): string => {
  const fill = isAsTyped(theme) && fillAround(theme);
  const start = theme.paintedOn?.ink !== undefined && ink === (theme.palette as Partial<WordPalette>).text?.primary ? theme.paintedOn.ink : ink;
  return fill ? inkFor(theme, { ink: start, on: wash === undefined ? [fill] : [fill, typeof wash === 'string' ? wash : glassOf(wash)], as: theme.paintedOn?.as }) : ink;
};

/**
 * The ink of a word a part writes straight on what lies around it (a label, a caption), held on the fill of the `Box`
 * around ({@link heldOnFill}). The `Box` hands every ink down as the theme typed it, so a part with a ground of its own
 * reads `palette.text` and keeps its words; only one that paints nothing, or a see-through `wash`, asks here.
 */
export const wordHere = (theme: InkTheme & { palette: WordPalette }, ink: WordInk, wash?: string | Glass): string =>
  heldOnFill(theme, theme.palette.text[ink], wash);

/** The colours of the gradient Card right around, and nothing in a filled `Box`, on a paper or on the page. */
export const cardFill = (theme: InkTheme): readonly string[] | undefined => (theme.paintedOn?.ink !== undefined && isAsTyped(theme) ? fillAround(theme) : undefined);

/**
 * `inkFor` for a word or a mark drawn straight on what lies around it in a colour of its own (a role's, a quiet one). A
 * gradient Card runs through the brand's colours, where the same colour as an ink is not seen, so there it is held on them.
 */
export const inkHere = (theme: InkTheme, request: InkRequest): string => {
  const fill = cardFill(theme);
  return inkFor(theme, fill ? { ...request, on: [fill, ...(request.on ?? [])] } : request);
};

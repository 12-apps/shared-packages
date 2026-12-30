import { alpha } from './color';
import { inkFor, type InkLayer, type InkTheme } from './ink-for';
import { fillAround, isAsTyped } from './page-around';
import { type PaintedRole, roleWord } from './role-paint';

/** What the label of a focused field reads of a theme: MUI's on the web, `UiTheme` on native. */
export type FieldLabelTheme = InkTheme & { palette: { primary: PaintedRole } };

/** A wash a field paints: its colours, one after another or as the stops of a gradient, at one share. */
export interface FieldWash {
  of: readonly string[];
  share: number;
}

/** The label stands half in the field and half out of it, so the wash is under it and is not. */
const underLabel = ({ of, share }: FieldWash): InkLayer => of.flatMap((color) => [alpha(color, 0), alpha(color, share)]);

/**
 * THE LABEL OF A FOCUSED FIELD (FUT-8240). MUI paints it in `primary.main`, which is a fill and need not read as a
 * word. This is the theme's primary as a word, moved only as far as the contrast the theme declares for text asks; one
 * that already reads is returned byte for byte. Inside a filled `Box` it is held on that fill, the wash over it.
 */
export const fieldLabelInk = (theme: FieldLabelTheme, wash?: FieldWash): string => {
  const fill = isAsTyped(theme) ? fillAround(theme) : undefined;
  const on = [...(fill ? [fill] : []), ...(wash ? [underLabel(wash)] : [])];
  return inkFor(theme, { ink: roleWord(theme.palette.primary), on, as: fill && theme.paintedOn?.as });
};

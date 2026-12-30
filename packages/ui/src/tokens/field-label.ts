import { alpha } from './color';
import { inkFor, type InkLayer, type InkTheme } from './ink-for';

/** What the label of a focused field reads of a theme: MUI's on the web, `UiTheme` on native. */
export type FieldLabelTheme = InkTheme & { palette: { primary: { main: string } } };

/** A wash a field paints: its colours, one after another or as the stops of a gradient, at one share. */
export interface FieldWash {
  of: readonly string[];
  share: number;
}

/** The label stands half in the field and half out of it, so the wash is under it and is not. */
const underLabel = ({ of, share }: FieldWash): InkLayer => of.flatMap((color) => [alpha(color, 0), alpha(color, share)]);

/**
 * THE LABEL OF A FOCUSED FIELD (FUT-8240). MUI paints it in `primary.main`, which is a fill and need not read as a
 * word. This is the theme's primary moved only as far as the contrast the theme declares for text asks; a
 * primary that already reads is returned byte for byte.
 */
export const fieldLabelInk = (theme: FieldLabelTheme, wash?: FieldWash): string =>
  inkFor(theme, { ink: theme.palette.primary.main, on: wash ? [underLabel(wash)] : [] });

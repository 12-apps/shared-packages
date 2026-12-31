import type { InkTheme } from './ink-for';
import { inkOnPaint } from './painted-ground';
import { type PaintedRole, roleWord } from './role-paint';

/** What the label of a focused field reads of a theme: MUI's on the web, `UiTheme` on native. */
export type FieldLabelTheme = InkTheme & { palette: { primary: PaintedRole } };

/**
 * THE LABEL OF A FOCUSED FIELD (FUT-8240). MUI paints it in `primary.main`, which is a fill and need not read as a
 * word. This is the theme's primary as a word, moved only as far as the contrast the theme declares for text asks; one
 * that already reads is returned byte for byte. It stands half on what the field `paints` and half on what lies around.
 */
export const fieldLabelInk = (theme: FieldLabelTheme, paints: readonly string[] = []): string =>
  inkOnPaint(theme, { ink: roleWord(theme.palette.primary), typed: theme.palette.primary.main, paints: [paints], straddles: true });

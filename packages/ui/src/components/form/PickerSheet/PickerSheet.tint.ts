import { TINT_ALPHA } from './PickerSheet.metrics';
import { isReadable } from '../../../tokens/color';
import { glassOf } from '../../../tokens/glass';
import { rgbaValues } from '../../../tokens/hold-contrast';
import type { InkTheme } from '../../../tokens/ink-for';
import { backOnPage } from '../../../tokens/page-around';
import { inkOnPaint } from '../../../tokens/painted-ground';
import { maybeOver } from '../../../tokens/role-paint';

/**
 * A `share` of a colour's OWN strength, on either renderer. The hairline is often a see-through ink already: named an
 * alpha of its own (0.5 over a 0.12 black) it came out four times stronger, and the words of a hovered row did not read.
 */
export const faded = (color: string, share: number): string =>
  glassOf({ color, share: isReadable(color) ? (rgbaValues(color)[3] ?? 1) * share : share });

type SheetTheme = InkTheme & { palette: { divider: string } };

/** A quiet control under the pointer or the finger, and the row under the keyboard cursor: the hairline at half its own strength. */
export const quietWash = ({ palette }: SheetTheme): string => faded(palette.divider, TINT_ALPHA.hoverWash);

/** A line the sheet draws on its own `paper`, the rule under the header and the close button's edge: the theme's hairline, as strong as the theme asks of an edge there, pressed or not. */
export const sheetLine = (theme: SheetTheme, paper: string): string =>
  inkOnPaint(backOnPage(theme), { ink: theme.palette.divider, paints: [paper, maybeOver(quietWash(theme))], as: 'nonText' });

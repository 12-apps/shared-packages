import { isReadable } from '../../../tokens/color';
import { inkFor, type InkTheme } from '../../../tokens/ink-for';

/**
 * The ink on a background the host chose (`fill`), on both renderers: the accent's own where it makes the theme's
 * number there, else its nearest shade that does. On a colour no ratio can be read from (a name such as `teal`) it
 * stays the accent's.
 */
export function fillInk(theme: InkTheme, accentInk: string, fill: string | undefined): string {
  if (!fill || !isReadable(fill)) return accentInk;
  return inkFor(theme, { ink: accentInk, on: [fill] });
}

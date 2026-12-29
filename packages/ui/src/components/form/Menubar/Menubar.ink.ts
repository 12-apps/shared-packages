import type { FillTheme } from '../../../tokens/brand-fill';
import { inkThrough } from '../../../tokens/brand-ramp';
import { alpha } from '../../../tokens/color';
import type { Absolutes } from '../../../tokens/hold-contrast';
import { fillAround, type SurfaceKeys } from '../../../tokens/page-around';

/** The theme a bar is drawn in, either renderer's. */
type BarTheme = FillTheme & SurfaceKeys & { palette: { text: { primary: string } } };

/** The paper a glass bar lays over what is behind it, thinner with `glass`. */
export const glassOf = ({ palette }: BarTheme, glass = false): string => alpha(palette.background.paper, glass ? 0.1 : 0.8);

/** The ink on that glass: the page's, held on what shows through it. */
export const inkOnGlass = (theme: BarTheme, absolutes: Absolutes, glass?: boolean): string =>
  inkThrough(theme, theme.palette.text.primary, absolutes, glassOf(theme, glass));

/** The ink of a bar with no fill of its own: the page's, and inside a filled `Box` its `own` (its `contrastText`), held on that fill. */
export const inkWithNoFill = (theme: BarTheme, own: string, absolutes: Absolutes): string =>
  fillAround(theme) ? inkThrough(theme, own, absolutes) : theme.palette.text.primary;

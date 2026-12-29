import type { FillTheme } from '../../../tokens/brand-fill';
import { inkThrough } from '../../../tokens/brand-ramp';
import type { Glass } from '../../../tokens/glass';
import type { Absolutes } from '../../../tokens/hold-contrast';
import { fillAround, type PartPaint, type SurfaceKeys } from '../../../tokens/page-around';

/** The theme a bar is drawn in, either renderer's. */
type BarTheme = FillTheme & SurfaceKeys & { palette: { text: { primary: string } } };

/** The paper a glass bar lays over what is behind it, thinner with `glass`. */
export const barGlass = ({ palette }: BarTheme, glass = false): Glass => ({ color: palette.background.paper, share: glass ? 0.1 : 0.8 });

/** The ink of a bar with no fill of its own: the page's, and inside a filled `Box` its `own` (its `contrastText`), held on that fill. */
export const inkWithNoFill = (theme: BarTheme, own: string, absolutes: Absolutes): string =>
  fillAround(theme) ? inkThrough(theme, own, absolutes) : theme.palette.text.primary;

/** What a bar paints under its logo and its end content: a glass one lays paper over a gradient Card, whose inks stop there (FUT-8193). */
export const underSlots = ({ paintedOn }: BarTheme, variant: string | undefined): PartPaint => (variant === 'glass' && paintedOn?.ink ? { veil: true } : { off: true });

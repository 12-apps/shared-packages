import type { FillRole } from './brand-fill';
import { tintOf } from './declared-role';
import { inkFor, type InkTheme } from './ink-for';

/** Whether `painted` is a brand's own colour: the label on it is held at the theme's number for a brand. */
const isBrandFill = (palette: InkTheme['palette'], painted: string): boolean => {
  const { primary, secondary } = palette as { primary?: FillRole; secondary?: FillRole };
  return [primary, secondary].some((brand) => brand !== undefined && [brand.main, tintOf(brand)].includes(painted));
};

/** The palette for the words on a surface painted `painted`, read on `fill` (what it shows): an ink the theme typed is kept where it reads there, else it is the nearest one that does. */
export function wordsOnFill<P extends InkTheme['palette']>({ palette, contrast }: { palette: P; contrast?: InkTheme['contrast'] }, fill: readonly string[], painted: string): P {
  const { text } = palette as P & { text?: { primary: string; secondary: string } };
  if (!text) return palette;
  const as = isBrandFill(palette, painted) ? 'brand' : 'text';
  const held = (ink: string): string => inkFor({ palette, contrast, heldOn: fill }, { ink, as });
  return { ...palette, text: { ...text, primary: held(text.primary), secondary: held(text.secondary) } };
}

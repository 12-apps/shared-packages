/**
 * THE PRODUCT'S TWO INKS, AND THE TWO RULES FOR CHOOSING BETWEEN THEM.
 *
 * Split out of `theme.ts` when that file reached the 400-line cap, and the seam
 * is a real one rather than a place the knife happened to land: everything here
 * answers one question — given a surface, which of the two inks goes on it —
 * and nothing here builds a palette. `theme.ts` keeps the tables and the
 * factories and imports the answers.
 *
 * Both functions stay exported from `theme.ts` as well, because both were
 * published from there and a caller should not have to learn about this file.
 */
import { getContrastRatio } from './color';

export const DARK_TEXT_PRIMARY = 'rgba(0, 0, 0, 0.87)';
export const LIGHT_TEXT_PRIMARY = '#fff';

/**
 * MUI's `getContrastText` with its threshold read off the theme: white where white reads at `min`
 * (the theme's `contrast.large`, the use MUI's own 3:1 is for) on the colour, the light mode's dark
 * ink otherwise. `min` has no default: the number is the theme's to state.
 */
export function contrastText(background: string, min: number): string {
  return getContrastRatio(background, LIGHT_TEXT_PRIMARY) >= min ? LIGHT_TEXT_PRIMARY : DARK_TEXT_PRIMARY;
}

/**
 * The two inks {@link inkOver} chooses between. They default to MUI's own pair
 * ({@link LIGHT_TEXT_PRIMARY} and {@link DARK_TEXT_PRIMARY}); a web caller with
 * a theme passes the pair its `palette.common` makes (`inkPair` in `./ink`), so
 * a host that re-tints white or black moves the choice with it (FUT-4215).
 */
export interface InkChoices {
  light: string;
  dark: string;
}

/**
 * The ink that reads on EVERY one of these fills (FUT-1924), where the fills are not the ink's to
 * move: `Switch`'s thumb travels the whole length of a checked track, and a `Banner` lies on a wash.
 * (A fill that may move takes `heldStops` in `./pair`, which finds both.)
 *
 * `incumbent`, the palette's own `contrastText` for the role, stays wherever it reads at `min`, the
 * theme's number for what is drawn, with no default here: a brand is repainted for a miss, not for
 * a better score (FUT-2066). Else it is whichever ink has the better WORST case across the fills; where neither
 * reads at `min` that is the less bad one. It is also what a fill that cannot be decomposed gets
 * ({@link getContrastRatio} throws, and a throw inside a style function takes the render down).
 */
export function inkOver(
  fills: readonly string[],
  incumbent: string,
  min: number,
  inks: InkChoices = { light: LIGHT_TEXT_PRIMARY, dark: DARK_TEXT_PRIMARY },
): string {
  try {
    const worstCase = (ink: string): number => Math.min(...fills.map((fill) => getContrastRatio(ink, fill)));
    const held = worstCase(incumbent);
    if (held >= min) return incumbent;
    const better = worstCase(inks.light) >= worstCase(inks.dark) ? inks.light : inks.dark;
    return worstCase(better) > held ? better : incumbent;
  } catch {
    return incumbent;
  }
}

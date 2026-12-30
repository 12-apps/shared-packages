import { belowDeclaredIn, wordsNamed } from './brand-palette.check';
import { solveBrandColors } from './brand-palette.core';
import type { BrandPalette, BrandPaletteInput } from './brand-palette.types';

/**
 * Every colour of a theme from its two brand colours, for one mode and one contrast, and every pair of them that no
 * colour could bring to its number: {@link solveBrandColors}, checked.
 *
 * @throws RangeError where a colour is not a 3 or 6 digit hex, or the mode is neither.
 */
export function solveBrandPalette(input: BrandPaletteInput): BrandPalette {
  const colors = solveBrandColors(input);
  return { ...colors, belowDeclared: belowDeclaredIn(wordsNamed(colors), colors.contrast) };
}

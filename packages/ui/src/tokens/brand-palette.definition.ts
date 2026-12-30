import { belowDeclaredIn, wordsNamed } from './brand-palette.check';
import type { BelowDeclared, BrandPaletteInput, BrandPaletteMode } from './brand-palette.types';
import { solveBrandPalette } from './brand-palette.whole';
import { createUiTheme, type UiPaletteColor, type UiPaletteSeed, type UiThemeOptions } from './theme';

/**
 * A THEME'S DEFINITION, AND ITS LINT. In a module of its own because it builds the theme: the solver
 * (`./brand-palette.core`) loads no theme builder, so a page that only solves its colours does not either.
 */

/** A theme's colours as a host states them: what a palette is solved from, and any role stated over it. */
export interface ThemeDefinition extends BrandPaletteInput {
  mode: BrandPaletteMode;
  /** The roles stated beside the brand colours, as `createUiTheme` takes them. */
  palette?: Omit<NonNullable<UiThemeOptions['palette']>, 'background'>;
}

/** What of a stated role is held at a number: the shades and the ink it draws, and only the shades somebody typed. */
const statedRole = ({ main, contrastText, ink, light, dark, hover }: UiPaletteColor, seed: UiPaletteSeed): object => {
  const typedIn = typeof seed === 'string' ? {} : seed;
  return { main, contrastText, hover, text: ink, ...(typedIn.light ? { light } : {}), ...(typedIn.dark ? { dark } : {}) };
};

/**
 * A lint for a theme's definition: every pair of ink and ground it states that reads under the number declared for it.
 * Nothing is corrected. Run it in the host's tests over its themes, and where a brand's colours are saved.
 *
 * `primary` and `secondary` alone return what {@link BrandPalette.belowDeclared} states: it is one list. A role stated
 * in `palette` takes the solved one's place in it, as it does in the theme. A role is named as in {@link BrandPalette}:
 * the theme's `danger` is `error`.
 */
export function checkThemeDefinition({ palette: stated = {}, ...input }: ThemeDefinition): BelowDeclared[] {
  const solved = solveBrandPalette(input);
  const { palette } = createUiTheme({ brandPalette: solved, palette: stated });
  const roles = (['primary', 'secondary', 'success', 'warning', 'danger', 'info'] as const).flatMap((key) => {
    const seed = stated[key];
    return seed === undefined ? [] : [[key === 'danger' ? 'error' : key, statedRole(palette[key], seed)]];
  });
  return belowDeclaredIn({ ...wordsNamed(solved), ...(Object.fromEntries(roles) as object) }, solved.contrast);
}

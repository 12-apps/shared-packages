import { darken, lighten } from './color';
import { DEFAULT_CONTRAST } from './contrast.core';
import { solidAtRest } from './hold-contrast';
import { contrastText } from './ink-over';
import type { UiPaletteColor, UiPaletteSeed } from './theme';

/**
 * ONE PALETTE ROLE FROM ITS SEED. Split out of `theme.ts` at its 400-line cap
 * and re-exported from there; both hosts of the web theme (`createUiTheme` and
 * `@12-apps/app-shell`'s `createAppTheme`) build their roles through it.
 */

/** MUI's `createPalette` default tonal offset, exactly. */
const TONAL_OFFSET = 0.2;

/** The ends the walk steps a fill toward. */
const ABSOLUTES = { white: '#fff', black: '#000' };

/**
 * MUI's `augmentColor` for a custom colour: derive whatever shade the seed
 * left out. `light` is one tonal offset up, `dark` one and a half down.
 */
export function augmentColor(seed: UiPaletteSeed): UiPaletteColor {
  const partial = typeof seed === 'string' ? { main: seed } : seed;
  const main = partial.main ?? partial.light ?? partial.dark;
  if (!main) {
    throw new Error('@12-apps/ui: a palette seed needs at least a `main` colour.');
  }
  return {
    main,
    light: partial.light ?? lighten(main, TONAL_OFFSET),
    dark: partial.dark ?? darken(main, TONAL_OFFSET * 1.5),
    contrastText: partial.contrastText ?? contrastText(main),
  };
}

/**
 * {@link augmentColor}, with the pair a fill is read in (`main` under
 * `contrastText`) held at `min`, the theme's `contrast.text` (FUT-8028).
 *
 * MUI takes white wherever white clears 3:1 and never moves the fill, so the
 * default light primary read 4.47:1. A pair that already makes `min` is
 * returned byte for byte. A seed that states its `contrastText` has decided
 * the pair itself and is kept as given. `light` and `dark` derive from the
 * SEED, not from the held fill, so a hover or a border built on them stays.
 */
export function paletteRole(seed: UiPaletteSeed, min: number = DEFAULT_CONTRAST.text): UiPaletteColor {
  const role = augmentColor(seed);
  if (typeof seed !== 'string' && seed.contrastText) return role;
  const { ink, fill } = solidAtRest(role.main, role.contrastText, ABSOLUTES, undefined, min);
  return { ...role, main: fill, contrastText: ink };
}

import { darken, lighten } from './color';
import { DEFAULT_CONTRAST } from './contrast.core';
import { isTranslucent, roleAtRest } from './hold-contrast';
import { hoverFill, hoverUnderInk, translucentHover } from './hover-fill';
import { ABSOLUTE_INK } from './ink.core';
import { contrastText } from './ink-over';
import type { UiPaletteColor, UiPaletteSeed } from './theme';

/**
 * ONE PALETTE ROLE FROM ITS SEED. Split out of `theme.ts` at its 400-line cap
 * and re-exported from there; both hosts of the web theme (`createUiTheme` and
 * `@12-apps/app-shell`'s `createAppTheme`) build their roles through it.
 */

/** MUI's `createPalette` default tonal offset, exactly. */
const TONAL_OFFSET = 0.2;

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
    ...(partial.hover ? { hover: partial.hover } : {}),
    ...(partial.declared ? { declared: partial.declared } : {}),
  };
}

/**
 * {@link augmentColor}, with the pair a fill is read in (`main` under
 * `contrastText`) held at `min`, the theme's `contrast.text` (FUT-8028).
 *
 * MUI takes white wherever white clears 3:1 and never moves the fill, so the
 * default light primary read 4.47:1. A pair that already makes `min` is
 * returned byte for byte; else the fill moves before the ink does, for as long as
 * it reads on `page`, the theme's own ground ({@link roleAtRest}). A seed that states its `contrastText` has decided
 * the pair itself and is kept as given. A translucent seed is kept as typed and its
 * ink chosen where it is painted, over `page` and `paper`. `light`
 * and `dark` derive from the SEED, not from the held fill, so a text or a border
 * built on them stays; `hover` is the shade a hovered fill paints under the ink.
 */
export function paletteRole(seed: UiPaletteSeed, min: number = DEFAULT_CONTRAST.text, page?: string, paper?: string): UiPaletteColor {
  const role = augmentColor(seed);
  if (typeof seed !== 'string' && seed.contrastText) return withHover(role, min);
  const { ink, fill } = roleAtRest(role.main, role.contrastText, ABSOLUTE_INK, min, { page, paper });
  const moved = fill !== role.main || ink !== role.contrastText;
  const declared = { main: role.main, contrastText: role.contrastText };
  const held = { ...role, main: fill, contrastText: ink, ...(moved ? { declared } : {}) };
  if (isTranslucent(fill)) return { ...held, hover: role.hover ?? translucentHover(held, [page, paper], min) };
  // A fill that did not move keeps its `dark`; one that did may have landed on it.
  if (fill === role.main) return withHover(held, min);
  return { ...held, hover: role.hover ?? hoverUnderInk(fill, role.dark, ink, min) };
}

/** `role` with its `hover` resolved: the one it states, else {@link hoverFill}'s. */
export const withHover = (role: UiPaletteColor, min: number = DEFAULT_CONTRAST.text): UiPaletteColor => ({
  ...role,
  hover: hoverFill(role, min),
});

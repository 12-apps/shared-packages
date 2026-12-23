import type { Theme } from '@mui/material/styles/index.js';

import { resolveContrast, type UiContrast, type UiContrastOptions } from './contrast.core';

/**
 * CONTRAST ON THE WEB: the MUI theme channel and its reader. The option and
 * its defaults are in `./contrast.core.ts`. MUI's own `contrastThreshold` is
 * not set from it: that one only picks an ink and never moves the fill.
 */
export { resolveContrast, type UiContrast, type UiContrastOptions } from './contrast.core';

declare module '@mui/material/styles' {
  interface Theme {
    /** The contrast this theme declares. Read it with `@12-apps/ui/tokens`' `themeContrast`. */
    contrast?: UiContrastOptions;
    /** The colours really behind what is drawn, where they are not the page and the paper. Data: no palette follows it. */
    grounds?: readonly string[];
    /** Those same `grounds` in the colours the theme typed, one for one: what a faint wash or a disabled text has to show as well as. */
    typedOn?: readonly string[];
    /** The `grounds` this theme's palette is calculated on (`./palette-role`'s `onGrounds`). */
    heldOn?: readonly string[];
    /** Under such `grounds`, the theme of the page around them: what a paper inside goes back to. */
    pageTheme?: Theme;
  }
  interface ThemeOptions {
    /** The contrast this theme declares. Read it with `@12-apps/ui/tokens`' `themeContrast`. */
    contrast?: UiContrastOptions;
    grounds?: readonly string[];
    typedOn?: readonly string[];
  }
  interface PaletteColor {
    /** The fill of a hovered solid under `contrastText`. Read it with `@12-apps/ui/tokens`' `solidRole`. */
    hover?: string;
    /** The pair before the theme's contrast moved it; left out where nothing moved, kept for a see-through one. */
    declared?: { main: string; contrastText: string };
  }
  interface SimplePaletteColorOptions {
    /** The fill of a hovered solid under `contrastText`; computed from the theme's contrast when left out. */
    hover?: string;
    /** The pair before the theme's contrast moved it; left out where nothing moved, kept for a see-through one. */
    declared?: { main: string; contrastText: string };
  }
}

/** The theme's contrast, resolved: a bare MUI theme declares none and gets the defaults. */
export const themeContrast = (theme: Theme): UiContrast => resolveContrast(theme.contrast);

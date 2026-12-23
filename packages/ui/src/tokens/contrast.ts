import type { Theme } from '@mui/material/styles/index.js';

import { resolveContrast, type UiContrast, type UiContrastOptions } from './contrast.core';
import { pageGrounds } from './hold-contrast';
import { hoverFill, type HoverRole } from './hover-fill';

/**
 * CONTRAST ON THE WEB: the MUI theme channel and its reader. The option and
 * its defaults are in `./contrast.core.ts`. MUI's own `contrastThreshold` is
 * not set from it: that one only picks an ink and never moves the fill.
 */
export { DEFAULT_CONTRAST, resolveContrast, type UiContrast, type UiContrastOptions } from './contrast.core';

declare module '@mui/material/styles' {
  interface Theme {
    /** The contrast this theme declares. Read it with `@12-apps/ui/tokens`' `themeContrast`. */
    contrast?: UiContrastOptions;
  }
  interface ThemeOptions {
    /** The contrast this theme declares. Read it with `@12-apps/ui/tokens`' `themeContrast`. */
    contrast?: UiContrastOptions;
  }
  interface PaletteColor {
    /** The fill of a hovered solid under `contrastText`. Read it with `@12-apps/ui/tokens`' `hoverFill`. */
    hover?: string;
    /** The pair before `contrast.text` moved it; left out where nothing moved, kept for a see-through one. */
    declared?: { main: string; contrastText: string };
    /** The role as a word on the page, held at `contrast.text`. */
    ink?: string;
  }
  interface SimplePaletteColorOptions {
    /** The fill of a hovered solid under `contrastText`; computed at `contrast.text` when left out. */
    hover?: string;
    /** The pair before `contrast.text` moved it; left out where nothing moved, kept for a see-through one. */
    declared?: { main: string; contrastText: string };
    /** The role as a word on the page, held at `contrast.text`. */
    ink?: string;
  }
}

/** The theme's contrast, resolved: a bare MUI theme declares none and gets the defaults. */
export const themeContrast = (theme: Theme): UiContrast => resolveContrast(theme.contrast);

/** {@link hoverFill} at the ratio `theme` declares: the fill a hovered solid of `role` paints. */
export const themeHoverFill = (theme: Theme, role: HoverRole): string => hoverFill(role, themeContrast(theme).text, pageGrounds(theme));

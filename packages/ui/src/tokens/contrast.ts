import type { Theme } from '@mui/material/styles/index.js';

import { resolveContrast, type UiContrast, type UiContrastOptions } from './contrast.core';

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
}

/** The theme's contrast, resolved: a bare MUI theme declares none and gets the defaults. */
export const themeContrast = (theme: Theme): UiContrast => resolveContrast(theme.contrast);

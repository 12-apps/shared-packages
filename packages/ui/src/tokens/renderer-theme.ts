/**
 * THE PALETTE BOTH RENDERERS' THEMES HAVE (FUT-7830).
 *
 * A colour rule that only reads the palette is the same rule on the web and on
 * a device, yet it cannot name MUI's `Theme` (a device has no MUI) nor
 * `UiTheme` (a web component holds MUI's). It takes this instead: the part the
 * two share by name and meaning, checked by the compiler at each call.
 *
 * Only shared names are here. MUI's `error` is `UiTheme`'s `danger`, so neither
 * is: a rule that needs that role takes the colour itself.
 */

import type { UiContrastOptions } from './contrast.core';

/** One role's four colours. */
export interface RendererPaletteColor {
  main: string;
  light: string;
  dark: string;
  contrastText: string;
}

export interface RendererPalette {
  mode: 'light' | 'dark';
  primary: RendererPaletteColor;
  secondary: RendererPaletteColor;
  success: RendererPaletteColor;
  warning: RendererPaletteColor;
  info: RendererPaletteColor;
  text: { primary: string; secondary: string; disabled: string };
  background: { default: string; paper: string };
  divider: string;
  action: {
    active: string;
    hover: string;
    selected: string;
    disabled: string;
    disabledBackground: string;
    focus: string;
  };
  grey: Record<50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900, string>;
  /**
   * MUI's own, which a host may have re-tuned (`contrastThreshold`). `UiTheme`
   * has none: read `contrastText` from `./ink-over`, the same rule at MUI's
   * defaults, where this is absent.
   */
  getContrastText?: (background: string) => string;
}

/** Any theme of the package: MUI's `Theme` on the web, `UiTheme` on a device. */
export interface RendererTheme {
  palette: RendererPalette;
  /** The ratios it declares; `resolveContrast` fills in what it leaves out. */
  contrast?: UiContrastOptions;
}

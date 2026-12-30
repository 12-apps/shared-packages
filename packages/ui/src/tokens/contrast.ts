import type { Theme } from '@mui/material/styles/index.js';

import { resolveContrast, type UiContrast, type UiContrastOptions } from './contrast.core';
import type { DeclaredRole } from './declared-role';
import type { PaletteExtras, UiSolvedColor } from './brand-palette.types';
import type { SurfaceKeys } from './page-around';

/**
 * CONTRAST ON THE WEB: the MUI theme channel and its reader. The option and
 * its defaults are in `./contrast.core.ts`. MUI's own `contrastThreshold` is
 * not set from it: that one only picks an ink and never moves the fill.
 */
export { type ContrastLevel, type DisabledLabelRange, resolveContrast, type UiContrast, type UiContrastOptions } from './contrast.core';

declare module '@mui/material/styles' {
  interface Theme {
    /** The contrast this theme declares. Read it with {@link themeContrast}. */
    contrast?: UiContrastOptions;
    /** Whether a `caption` is drawn quieter; unset, it is. */
    captionFade?: boolean;
    /** The colours really behind what is drawn, where they are not the page and the paper. Data: no palette follows it. */
    grounds?: readonly string[];
    /** Those same `grounds` in the colours the theme typed, one for one: what a faint wash or a disabled text has to show as well as. */
    typedOn?: readonly string[];
    /** The `grounds` this theme's palette is calculated on (`./palette-role`'s `onGrounds`). */
    heldOn?: readonly string[];
    /** What any other part paints under its content (a filled Box), beside the palette it hands down. */
    paintedOn?: SurfaceKeys['paintedOn'];
    /** Under such `grounds`, the theme of the page around them: what a paper inside goes back to. */
    pageTheme?: Theme;
  }
  interface ThemeOptions {
    /** The contrast this theme declares. Read it with {@link themeContrast}. */
    contrast?: UiContrastOptions;
    /** Whether a `caption` is drawn quieter; unset, it is. */
    captionFade?: boolean;
    grounds?: readonly string[];
    typedOn?: readonly string[];
  }
  interface PaletteColor {
    /** The fill of a hovered solid under `contrastText`. Read it with `./palette-role`'s `solidRole`. */
    hover?: string;
    /** The role's colour as a word or a mark on the plain page, at the theme's `text`. Read it with `./ink-for`'s `inkFor`. */
    ink?: string;
    /** The role as it was typed, before the theme's contrast moved it. Read it with `./declared-role`'s `tintOf`. */
    declared?: DeclaredRole;
    // A solved role's own (`./brand-palette.types`'s `UiSolvedColor`): what else its colour is, on what it was solved for.
    text?: UiSolvedColor['text'];
    mark?: UiSolvedColor['mark'];
    selectedText?: UiSolvedColor['selectedText'];
    selectedMark?: UiSolvedColor['selectedMark'];
    wash?: UiSolvedColor['wash'];
    washInk?: UiSolvedColor['washInk'];
    bannerWash?: UiSolvedColor['bannerWash'];
    bannerBorder?: UiSolvedColor['bannerBorder'];
    outline?: UiSolvedColor['outline'];
    ground?: UiSolvedColor['ground'];
    border?: UiSolvedColor['border'];
    hue?: UiSolvedColor['hue'];
  }
  interface SimplePaletteColorOptions {
    /** The fill of a hovered solid under `contrastText`; computed from the theme's contrast when left out. */
    hover?: string;
    /** The role's colour as a word or a mark on the plain page, at the theme's `text`. Read it with `./ink-for`'s `inkFor`. */
    ink?: string;
    /** The role as it was typed, before the theme's contrast moved it. Read it with `./declared-role`'s `tintOf`. */
    declared?: DeclaredRole;
    // A solved role's own (`./brand-palette.types`'s `UiSolvedColor`): what else its colour is, on what it was solved for.
    text?: UiSolvedColor['text'];
    mark?: UiSolvedColor['mark'];
    selectedText?: UiSolvedColor['selectedText'];
    selectedMark?: UiSolvedColor['selectedMark'];
    wash?: UiSolvedColor['wash'];
    washInk?: UiSolvedColor['washInk'];
    bannerWash?: UiSolvedColor['bannerWash'];
    bannerBorder?: UiSolvedColor['bannerBorder'];
    outline?: UiSolvedColor['outline'];
    ground?: UiSolvedColor['ground'];
    border?: UiSolvedColor['border'];
    hue?: UiSolvedColor['hue'];
  }
  interface TypeAction {
    /** The label of a control that is off, on `disabledBackground`: see `./disabled-ink`. */
    disabledOnFill?: string;
    /** The label of a control that is off, on the bare page: see `./disabled-ink`. */
    disabledOnPage?: string;
  }
  // What a solved palette states beside its roles (`./brand-palette.types`'s `PaletteExtras`); any other theme has none.
  interface Palette {
    border?: PaletteExtras['border'];
    focus?: PaletteExtras['focus'];
    scrim?: PaletteExtras['scrim'];
    shadow?: PaletteExtras['shadow'];
    shadowTint?: PaletteExtras['shadowTint'];
    scrimTint?: PaletteExtras['scrimTint'];
    elevation?: PaletteExtras['elevation'];
    favourite?: PaletteExtras['favourite'];
    favouriteWash?: PaletteExtras['favouriteWash'];
    selectedPillBorder?: PaletteExtras['selectedPillBorder'];
    promo?: PaletteExtras['promo'];
    band?: PaletteExtras['band'];
    shelf?: PaletteExtras['shelf'];
  }
  interface PaletteOptions {
    border?: PaletteExtras['border'];
    focus?: PaletteExtras['focus'];
    scrim?: PaletteExtras['scrim'];
    shadow?: PaletteExtras['shadow'];
    shadowTint?: PaletteExtras['shadowTint'];
    scrimTint?: PaletteExtras['scrimTint'];
    elevation?: PaletteExtras['elevation'];
    favourite?: PaletteExtras['favourite'];
    favouriteWash?: PaletteExtras['favouriteWash'];
    selectedPillBorder?: PaletteExtras['selectedPillBorder'];
    promo?: PaletteExtras['promo'];
    band?: PaletteExtras['band'];
    shelf?: PaletteExtras['shelf'];
  }
}

/** The theme's contrast, resolved: a bare MUI theme declares none and gets the defaults. */
export const themeContrast = (theme: Theme): UiContrast => resolveContrast(theme.contrast);

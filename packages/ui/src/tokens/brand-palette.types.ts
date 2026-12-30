import type { UiContrast, UiContrastOptions } from './contrast.core';
import type { UiPalette } from './theme';

/** What `./brand-palette` takes and returns. Types only: a module that reads a solved palette loads no solver. */

export type BrandPaletteMode = 'light' | 'dark';

/** What a palette is solved from. */
export interface BrandPaletteInput {
  /** `#RGB` or `#RRGGBB`; left out, `null` or `''` takes the package's own primary for the mode. */
  primary?: string | null;
  /** As {@link BrandPaletteInput.primary}, each colour on its own. */
  secondary?: string | null;
  mode: BrandPaletteMode;
  /** The contrast to solve for; WCAG AA where left out, `brand` as `text`. */
  contrast?: UiContrastOptions;
}

/** The hovered and pressed fill of a role, one step darker, and one step lighter: each under the role's `contrastText`. */
export interface PaletteShades {
  dark: string;
  light: string;
}

/** One of the two brand colours, and every use of it. */
export interface BrandPaletteRole extends PaletteShades {
  /** The colour as typed, written `#RRGGBB`: a fill, a band, a selected tab. */
  main: string;
  /** The ink on a `main` fill, at `brand`. */
  contrastText: string;
  /** The colour as a WORD on the page and the card, at `text`. */
  text: string;
  /** The colour as a MARK (an icon, a line, a focus ring) on the page and the card, at `nonText`. */
  mark: string;
  /** The colour as a word on `action.selected` and `action.hover`, at `text`. */
  selectedText: string;
  /** The colour as a mark on `action.selected` and `action.hover`, at `nonText`. */
  selectedMark: string;
  /** A faint tint of `main` over the page: a read chip's ground. */
  wash: string;
  /** A word on {@link BrandPaletteRole.wash}, at `text`. */
  washInk: string;
  /** The same tint over the card: a banner's ground. */
  bannerWash: string;
  /** A stronger tint over the card: a banner's line, decorative. */
  bannerBorder: string;
  /** The edge a `main` fill has to draw to be seen: `mark` where the fill reads under `nonText` on the page or the card, else `null`. */
  outline: string | null;
}

/** A meaning: success, warning, error or info. */
export interface StatusPaletteRole extends PaletteShades {
  /** At `text` on the page, the card and its own `ground`. */
  main: string;
  /** The ink on a `main` fill, at `text`. */
  contrastText: string;
  /** The soft ground of a chip or a banner; its ink is `main`. */
  ground: string;
  /** An outline, at `nonText` on the page and the card. */
  border: string;
  /** The hue it was drawn at, in OKLCH degrees. */
  hue: number;
}

export type PaletteStatus = 'success' | 'warning' | 'error' | 'info';
export type PaletteGreyStop = 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900;
export type PaletteGreyAccent = 'A100' | 'A200' | 'A400' | 'A700';

/** A surface tinted with the exact primary, and the inks solved to read on it. */
export interface TintedSurface {
  /** The opaque tint. */
  ground: string;
  /** The primary as a word on the ground, a step above `text`. */
  text: string;
  /** The muted ink on the ground, a step above `text`. */
  muted: string;
  /** The primary as a mark on the ground, at `nonText`. */
  mark: string;
}

/** A label painted over a photograph. */
export interface PalettePromo {
  fill: string;
  ink: string;
  border: string;
}

/** A pair of ink and ground that reads under the number declared for it. Both are named by their path in the palette. */
export interface BelowDeclared {
  /** The ink: `primary.contrastText`. */
  role: string;
  /** What it stands on: `primary.main`. */
  ground: string;
  /** What the pair reads, unrounded. */
  ratio: number;
  /** What it was asked to read. */
  declared: number;
}

/** What a palette states beside its roles, its inks and its grounds: {@link BrandPalette} and a theme's own palette both carry it. */
export interface PaletteExtras {
  /** The outline that delimits a control, a step above `nonText` on the page and the card. */
  border: string;
  /** Every second band of a list: a tint of the primary that shows on the page. */
  band: TintedSurface;
  /** A quieter tint than {@link PaletteExtras.band}. */
  shelf: TintedSurface;
  /** The colour an elevation's shadow is drawn in. */
  elevation: string;
  /** Near black and near white, in the primary's hue. */
  common: { black: string; white: string };
  /** The focus ring. */
  focus: string;
  scrim: string;
  shadow: string;
  /** The colour a shadow drawn by hand is painted in. */
  shadowTint: string;
  /** The colour a scrim over a photograph is painted in. */
  scrimTint: string;
  favourite: string;
  favouriteWash: string;
  /** The outline of a card-coloured pill on a band of the exact primary. */
  selectedPillBorder: string;
  promo: PalettePromo;
}

/**
 * What a role of a solved palette carries in a theme beside its fill, by the names and meanings of
 * {@link BrandPaletteRole} and {@link StatusPaletteRole}. No other role has them.
 */
export interface UiSolvedColor extends Partial<Pick<BrandPaletteRole, Exclude<keyof BrandPaletteRole, 'main' | 'light' | 'dark' | 'contrastText'>>> {
  /** A status' soft ground. */
  ground?: string;
  /** A status' line. */
  border?: string;
  hue?: number;
}

/** Every colour of a theme, solved from two brand colours, a mode and a contrast. */
export interface BrandPalette extends PaletteExtras, Record<PaletteStatus, StatusPaletteRole> {
  mode: BrandPaletteMode;
  /** The contrast it was solved for, every number resolved. */
  contrast: UiContrast;
  primary: BrandPaletteRole;
  secondary: BrandPaletteRole;
  background: { default: string; paper: string };
  text: { primary: string; secondary: string; disabled: string };
  /** A decorative hairline: no contrast is asked of it. */
  divider: string;
  action: {
    active: string;
    hover: string;
    selected: string;
    focus: string;
    /** WCAG 1.4.3 exempts an inactive control: neither is held against the other. */
    disabled: string;
    disabledBackground: string;
  };
  /** `50` to `400` carry `common.black` at `text`, `600` to `900` carry `common.white`. */
  grey: Record<PaletteGreyStop | PaletteGreyAccent, string>;
  /** The same colours as `createUiTheme` puts them in a theme: `error` is its `danger`, and every role is marked as solved. */
  uiPalette: UiPalette;
  /** Every pair that no colour could bring to its number. Empty for most brands. */
  belowDeclared: BelowDeclared[];
}

/** A {@link BrandPalette} that was not checked: it carries every colour, and no list of what reads under its number. */
export type SolvedBrandColors = Omit<BrandPalette, 'belowDeclared'>;

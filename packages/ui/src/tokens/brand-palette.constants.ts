import type { BrandPaletteMode, PaletteGreyAccent, PaletteGreyStop, PaletteStatus } from './brand-palette.types';

/** EVERY NUMBER `./brand-palette` SOLVES WITH. The contrast itself is the theme's (`./contrast.core`). */

/** What the body ink reads at least, whatever `text` a theme declares. */
export const BODY_INK = 7;
/** What an ink read on a ground that a renderer blends keeps above `text`, so that its rounding cannot take the ink under. */
export const TEXT_MARGIN = 0.1;
/** What the disabled ink and a control's border keep above `nonText`. */
export const MARK_MARGIN = 0.05;

/** `[OKLCH lightness, chroma]` of a neutral. */
type Stop = readonly [number, number];
export interface NeutralStops {
  page: Stop;
  paper: Stop;
  hover: Stop;
  divider: Stop;
  text: Stop;
  /** The lightness each solved ink starts its walk from. */
  mutedFrom: number;
  disabledFrom: number;
  borderFrom: number;
  disabledGround: number;
  /** How much further than `hover` the focus ground stands from the page. */
  focusStep: number;
}

export const NEUTRALS: Readonly<Record<BrandPaletteMode, NeutralStops>> = {
  light: { page: [0.985, 0.006], paper: [0.998, 0.002], hover: [0.945, 0.012], divider: [0.905, 0.014], text: [0.22, 0.012], mutedFrom: 0.56, disabledFrom: 0.68, borderFrom: 0.7, disabledGround: 0.925, focusStep: -0.02 },
  dark: { page: [0.17, 0.012], paper: [0.215, 0.014], hover: [0.275, 0.016], divider: [0.32, 0.016], text: [0.955, 0.006], mutedFrom: 0.68, disabledFrom: 0.5, borderFrom: 0.48, disabledGround: 0.3, focusStep: 0.02 },
};

/** The muted ink's chroma, and a control border's, against the neutral each comes from. */
export const MUTED_CHROMA = 1.2;
export const BORDER_CHROMA = 1.6;

/** How far one step of a walk moves a lightness. */
export const LIGHTNESS_STEP = 0.005;

/** The lightness the page may take while both fills look for a ground they stand out on. */
export const PAGE_BAND: Readonly<Record<BrandPaletteMode, readonly [number, number]>> = { light: [0.97, 1], dark: [0, 0.22] };

/** Each meaning's own hue, and the band it may turn in. */
export const STATUS_HUES: Readonly<Record<PaletteStatus, { anchor: number; band: readonly [number, number] }>> = {
  success: { anchor: 150, band: [128, 178] },
  warning: { anchor: 78, band: [62, 96] },
  error: { anchor: 27, band: [14, 40] },
  info: { anchor: 250, band: [226, 272] },
};
export const STATUS_CHROMA = 0.15;
/** Where a status' fill, its border and its soft ground start, and the share of its chroma the ground keeps. */
export const STATUS_STOPS: Readonly<Record<BrandPaletteMode, { main: number; border: number; ground: number; groundChroma: number }>> = {
  light: { main: 0.56, border: 0.72, ground: 0.965, groundChroma: 0.22 },
  dark: { main: 0.74, border: 0.5, ground: 0.3, groundChroma: 0.35 },
};
/** How far, in degrees, a meaning is turned from a brand's hue. */
export const STATUS_HUE_GAP = 20;
/** A brand colour under this chroma has no hue a meaning could be taken for. */
export const CHROMATIC = 0.05;

export const FAVOURITE = { anchor: 8, band: [350, 22], chroma: 0.19, from: { light: 0.58, dark: 0.72 }, wash: 0.14 } as const;
/** The card at this opacity over a photograph is the disc the favourite mark stands on. */
export const DISC_OPACITY = 0.8;
/** The promo label's fill is painted at this opacity over a photograph. */
export const PROMO_OPACITY = 0.94;

/** How far `dark` and `light` start from `main`. */
export const SHADE_STEP = 0.06;
/** `[lightness, most chroma]` of the tinted inks a fill carries. */
export const LIGHT_INK: Stop = [0.99, 0.01];
export const DARK_INK: Stop = [0.2, 0.04];

/** How strong `main` is over the page in a wash, over the card in a banner's line, and over the card in a selected row. */
export const WASH = 0.12;
export const BANNER_LINE = 0.4;
export const SELECTED = 0.16;

/** MUI's grey ladder, as lightness. */
export const GREY_LIGHTNESS: Readonly<Record<PaletteGreyStop, number>> = {
  50: 0.985,
  100: 0.97,
  200: 0.949,
  300: 0.907,
  400: 0.798,
  500: 0.699,
  600: 0.562,
  700: 0.493,
  800: 0.379,
  900: 0.248,
};
export const GREY_ACCENTS: Readonly<Record<PaletteGreyAccent, PaletteGreyStop>> = { A100: 100, A200: 200, A400: 400, A700: 700 };

/** A tint's strength, and how visible it stays on the page: how far a step SHOWS, not how well anything reads. */
export const BAND = { strength: 0.1, shows: { light: 1.13, dark: 1.17 } } as const;
export const SHELF = { strength: 0.04, shows: { light: 1.055, dark: 1.07 } } as const;
/** How strong a tint may grow while it does not show, and by how much at a time. */
export const TINT_MOST = 0.4;
export const TINT_GROW = 0.005;

/** `[lightness, most chroma]` of the near black, the shadow and the elevation, and the lightness of the near white. */
export const NEAR_BLACK: Stop = [0.15, 0.03];
export const NEAR_WHITE = 0.995;
export const SHADOW: Stop = [0.2, 0.04];
export const ELEVATION: Stop = [0.05, 0.02];
export const SCRIM_OPACITY = { light: 0.48, dark: 0.62 } as const;
export const SHADOW_OPACITY = { light: 0.14, dark: 0.45 } as const;

/** The least chroma `cap` leaves, and the share of the source's own it allows. */
export const CAP = { least: 0.004, share: 0.5 } as const;

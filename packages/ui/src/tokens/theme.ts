import { darken, lighten } from './color';
import { contrastText, DARK_TEXT_PRIMARY, inkOver } from './ink-over';

/*
  RE-EXPORTED rather than moved out of the public surface. Both were published
  from here, and `ink-over.ts` exists because this file reached the 400-line cap
  — a caller should not have to learn that.
*/
export { contrastText, inkOver };
import type { PaletteExtras, PaletteGreyAccent, SolvedBrandColors, UiSolvedColor } from './brand-palette.types';
import { brandRole } from './brand-role';
import { BREAKPOINTS, type UiBreakpoint } from './breakpoints';
import {
  densityFieldHeight,
  densitySpacingUnit,
  resolveDensityFactor,
  type DensityLevel,
  type ResolvedDensity,
} from './density.core';
import { resolveFieldHeight } from './field-height.core';
import { DEFAULT_BRAND } from './default-brand';
import { resolveContrast, type StatedContrast, type UiContrastOptions } from './contrast.core';
import { type DeclaredRole, inkOfSeed } from './declared-role';
import { DEFAULT_FIELD_RADIUS } from './field-radius.core';
import { inkFor } from './ink-for';
import type { HeadingLevel } from './heading-scale';
import { HEADING_STEPS } from './heading-steps';
import { FONT_WEIGHTS, TYPE_SIZES, type UiFontWeight, type UiHeadingStep, type UiTypeStep } from './type-tables';
import type { SizeValue } from './vocabulary';

// Re-exported so a caller of `@12-apps/ui/tokens` (or `./theme` directly) gets
// the density types alongside `UiThemeOptions.density` without a second import.
export type { DensityLevel, ResolvedDensity };
// Tables in a module of their own: a component that reads one does not load the theme builder.
export { FONT_WEIGHTS, TYPE_SIZES, WEB_FONT_FAMILY, WEB_MONOSPACE_FONT_FAMILY } from './type-tables';
export type { UiFontWeight, UiHeadingStep, UiTypeStep } from './type-tables';
export { DEFAULT_BRAND };

/**
 * THE THEME BOTH RENDERERS READ.
 *
 * On the web every component styles itself from MUI's `Theme`, which is built
 * by the host (`@12-apps/app-shell`'s `createAppTheme` in the origin apps) and
 * reaches a component through emotion's context. React Native has no emotion,
 * no CSS and no MUI, so a native `Button` needs the same decisions — the
 * palette, the spacing unit, the radius, the type scale — from somewhere that
 * does not import a renderer.
 *
 * This is that somewhere. `UiTheme` is a plain object of numbers and colour
 * strings. `createUiTheme` derives it the way MUI's `createPalette` derives its
 * own: a `light` shade is `lighten(main, 0.2)`, a `dark` shade `darken(main,
 * 0.3)`, `contrastText` flips at a 3:1 ratio against `rgba(0, 0, 0, 0.87)`.
 * Same seeds in, same shades out, on both sides — that is the whole basis for
 * a native button being the web button's colour and not a near miss.
 *
 * Numbers are in px on the web and dp on native; both are the CSS-pixel unit
 * a design is drawn in, so a `fontSize: 16` here IS `1rem` in a web style
 * and `16` in a `StyleSheet`. The web components keep their `rem` strings and
 * derive them from these numbers where the two meet (see `px()` below and the
 * `*.metrics.ts` file beside each ported component).
 *
 * `danger` and `neutral` are this package's names (see `./scales`); `danger`
 * is MUI's `error` and `neutral` is drawn from the grey ramp the way
 * `Button.styles.ts` has always drawn it.
 */

export type UiThemeMode = 'light' | 'dark';

export interface UiPaletteColor extends UiSolvedColor {
  main: string;
  light: string;
  dark: string;
  contrastText: string;
  /** The fill of a hovered or pressed solid under `contrastText`; calculated by `./brand-fill` and `./palette-role`. */
  hover?: string;
  /** This colour as a WORD or an icon on the theme's plain surfaces: `main` where it reads there, else its nearest shade that does. A theme read from a bare MUI one has none: `inkFor` calculates it, once per theme. */
  ink?: string;
  /** The role as it was typed, where the theme's contrast calculated a colour of it. */
  declared?: DeclaredRole;
}

export type UiGreyStep = 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900;

/** A solved palette states {@link PaletteExtras} too; any other leaves them out. */
export interface UiPalette extends Partial<PaletteExtras> {
  mode: UiThemeMode;
  primary: UiPaletteColor;
  secondary: UiPaletteColor;
  success: UiPaletteColor;
  warning: UiPaletteColor;
  info: UiPaletteColor;
  danger: UiPaletteColor;
  neutral: UiPaletteColor;
  text: { primary: string; secondary: string; disabled: string };
  background: { default: string; paper: string };
  /** The one ink of every unfilled button's label on a turned-over surface (`InverseTheme` sets it); unset, its colour's own. */
  labelInk?: string;
  divider: string;
  action: {
    active: string;
    hover: string;
    selected: string;
    disabled: string;
    disabledBackground: string;
    /** The label of a control that is off, on `disabledBackground`: a host may state it, else `./disabled-ink` calculates it when it is first read. */
    disabledOnFill?: string;
    /** The same label on the bare page, its papers and its raised and sunken surfaces. */
    disabledOnPage?: string;
    focus: string;
  };
  grey: Record<UiGreyStep, string> & Partial<Record<PaletteGreyAccent, string>>;
}

export interface UiTypography {
  /**
   * Native has no fallback stacks: a font is either installed and named, or
   * `undefined` and the platform's own. The web default is MUI's Roboto stack.
   */
  fontFamily: string | undefined;
  monospaceFontFamily: string | undefined;
  sizes: Record<SizeValue, UiTypeStep>;
  weights: Record<UiFontWeight, number>;
  heading: Record<HeadingLevel, UiHeadingStep>;
}

export interface UiTheme extends StatedContrast {
  mode: UiThemeMode;
  palette: UiPalette;
  /** The black a web host names as its MUI `palette.common.black`; read only by the ink on a white ground. */
  hostBlack?: string;
  /** MUI's `theme.spacing(n)`: `n` units of {@link UiTheme.spacingUnit}, in px. */
  spacing: (units: number) => number;
  spacingUnit: number;
  /**
   * `md` is MUI's `shape.borderRadius`; `sm`–`xl` are its halves and doubles.
   * `field` is not on that scale: it is the one corner every field is drawn
   * with (see `./field-radius.core`), MUI's `theme.fieldRadius` on the web.
   */
  radius: { sm: number; md: number; lg: number; xl: number; full: number; field: number };
  /**
   * The standard field height, in multiples of the default font size — MUI's
   * `theme.fieldHeight` on the web. `fieldHeightPx(theme.fieldHeight, size)`
   * (`./field-height.core`) is the dp a field of `size` lays out at.
   */
  fieldHeight: number;
  /**
   * The resolved density (FUT-2764): `factor` scales the type scale, the
   * spacing unit and `fieldHeight` together (see `./density.core`); `level`
   * is present only when a NAMED level was given, absent for a raw numeric
   * `density`. Always resolved — `factor` is never optional. Unset resolves
   * to `{ level: 'normal', factor: 1 }`, today's numbers exactly.
   */
  density: ResolvedDensity;
  typography: UiTypography;
  zIndex: { appBar: number; drawer: number; modal: number; snackbar: number; tooltip: number };
  /** MUI's `breakpoints.values`, in px (see `./breakpoints`). */
  breakpoints: Record<UiBreakpoint, number>;
}

/** A seed for one palette slot: a hex `main`, or any subset of the four shades. */
export type UiPaletteSeed = string | Partial<Omit<UiPaletteColor, keyof UiSolvedColor>>;

export interface UiThemeOptions {
  mode?: UiThemeMode;
  /**
   * Every colour, solved from two brand colours by `solveBrandPalette` or `solveBrandColors` of
   * `@12-apps/ui/tokens/brand-palette`, and copied as it is. The mode and the contrast are the palette's. A role stated in `palette` wins over the solved one.
   * A `RangeError` where another `mode` or `contrast`, or a `palette.background`, is stated beside it.
   */
  brandPalette?: SolvedBrandColors;
  palette?: Partial<{
    primary: UiPaletteSeed;
    secondary: UiPaletteSeed;
    success: UiPaletteSeed;
    warning: UiPaletteSeed;
    info: UiPaletteSeed;
    danger: UiPaletteSeed;
    background: Partial<UiPalette['background']>;
  }>;
  /** The contrast the theme's colours are read at (`./contrast.core`); WCAG AA where left out, `brand` as `text`. */
  contrast?: UiContrastOptions;
  /** Whether a `caption` Text is drawn quieter (as unset); `false` keeps its full ink. A Text's own `fade` wins. */
  captionFade?: boolean;
  typography?: Partial<Pick<UiTypography, 'fontFamily' | 'monospaceFontFamily'>>;
  /**
   * `spacingUnit` and `fieldHeight` below still win over EVERYTHING, including
   * this — density only supplies THEIR fallback, the same `??` pattern those
   * two already use. Precedence, highest first: an explicit `spacingUnit` /
   * `fieldHeight` option > a numeric `density` (used as the factor directly,
   * no table lookup) > `densityFactors[level]` (below) > the built-in table
   * (`compact` 0.9 / `normal` 1 / `comfortable` 1.1). No `density` at all is
   * `'normal'`, factor `1` — today, byte-for-byte. A numeric `density` that is
   * not a positive, finite number (`0`, negative, `NaN`, `Infinity`) falls back
   * to `'normal'` the same way; a `densityFactors` entry that isn't falls back
   * to the built-in table's value for that level (see `./density.core`).
   *
   * A named level (`density: 'compact'`, e.g. a backoffice app), no
   * `density` at all (`'normal'`, e.g. a storefront), or a raw factor
   * (`density: 1.15`, e.g. a kiosk app whose own hardware needs a value
   * none of the three names fit).
   */
  density?: DensityLevel | number;
  /** A repository's own factor for a named level, overriding the built-in table above. */
  densityFactors?: Partial<Record<DensityLevel, number>>;
  spacingUnit?: number;
  /** The radius every field is drawn with, in dp. Defaults to {@link DEFAULT_FIELD_RADIUS}. */
  fieldRadius?: number;
  /** The standard field height, in multiples of the default font size. Defaults to 2.5. */
  fieldHeight?: number;
  /** A host's own breakpoints, over MUI's defaults (`./breakpoints`). */
  breakpoints?: Partial<Record<UiBreakpoint, number>>;
}

/** The px value as the rem string the web components write. */
export const px = (value: number): string => `${value / 16}rem`;

/** MUI's `createPalette` default tonal offset, exactly. */
const TONAL_OFFSET = 0.2;

export const GREY: Record<UiGreyStep, string> = {
  50: '#fafafa',
  100: '#f5f5f5',
  200: '#eeeeee',
  300: '#e0e0e0',
  400: '#bdbdbd',
  500: '#9e9e9e',
  600: '#757575',
  700: '#616161',
  800: '#424242',
  900: '#212121',
};

/** MUI's semantic defaults per mode. These are declared shades, not derived. */
const SEMANTIC_DEFAULTS: Record<
  UiThemeMode,
  Record<'success' | 'warning' | 'info' | 'danger', UiPaletteColor>
> = {
  light: {
    success: { main: '#2e7d32', light: '#4caf50', dark: '#1b5e20', contrastText: '#fff' },
    warning: { main: '#ed6c02', light: '#ff9800', dark: '#e65100', contrastText: '#fff' },
    info: { main: '#0288d1', light: '#03a9f4', dark: '#01579b', contrastText: '#fff' },
    danger: { main: '#d32f2f', light: '#ef5350', dark: '#c62828', contrastText: '#fff' },
  },
  dark: {
    success: { main: '#66bb6a', light: '#81c784', dark: '#388e3c', contrastText: DARK_TEXT_PRIMARY },
    warning: { main: '#ffa726', light: '#ffb74d', dark: '#f57c00', contrastText: DARK_TEXT_PRIMARY },
    info: { main: '#29b6f6', light: '#4fc3f7', dark: '#0288d1', contrastText: DARK_TEXT_PRIMARY },
    danger: { main: '#f44336', light: '#e57373', dark: '#d32f2f', contrastText: '#fff' },
  },
};

const MODE_DEFAULTS: Record<
  UiThemeMode,
  Pick<UiPalette, 'text' | 'background' | 'divider' | 'action'>
> = {
  light: {
    text: { primary: DARK_TEXT_PRIMARY, secondary: 'rgba(0, 0, 0, 0.6)', disabled: 'rgba(0, 0, 0, 0.38)' },
    background: { default: '#fff', paper: '#fff' },
    divider: 'rgba(0, 0, 0, 0.12)',
    action: {
      active: 'rgba(0, 0, 0, 0.54)',
      hover: 'rgba(0, 0, 0, 0.04)',
      selected: 'rgba(0, 0, 0, 0.08)',
      disabled: 'rgba(0, 0, 0, 0.26)',
      disabledBackground: 'rgba(0, 0, 0, 0.12)',
      focus: 'rgba(0, 0, 0, 0.12)',
    },
  },
  dark: {
    text: { primary: '#fff', secondary: 'rgba(255, 255, 255, 0.7)', disabled: 'rgba(255, 255, 255, 0.5)' },
    background: { default: '#121212', paper: '#121212' },
    divider: 'rgba(255, 255, 255, 0.12)',
    action: {
      active: '#fff',
      hover: 'rgba(255, 255, 255, 0.08)',
      selected: 'rgba(255, 255, 255, 0.16)',
      disabled: 'rgba(255, 255, 255, 0.3)',
      disabledBackground: 'rgba(255, 255, 255, 0.12)',
      focus: 'rgba(255, 255, 255, 0.12)',
    },
  },
};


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

/** A brand's role: its `main` as typed, and the ink the seed left out calculated for the theme ({@link brandRole}). */
const brandOf = (theme: Parameters<typeof brandRole>[0], seed: UiPaletteSeed): UiPaletteColor => {
  const role = augmentColor(seed);
  const { hover, declared, contrastText: ink = undefined } = typeof seed === 'string' ? {} : seed;
  return brandRole(theme, {
    ...role,
    contrastText: inkOfSeed(ink, declared, role.contrastText),
    ...(hover ? { hover } : {}),
    declared: declared ?? { main: role.main, contrastText: role.contrastText, inkStated: ink != null },
  });
};

const semantic = (
  mode: UiThemeMode,
  key: 'success' | 'warning' | 'info' | 'danger',
  seed: UiPaletteSeed | undefined,
): UiPaletteColor => (seed === undefined ? SEMANTIC_DEFAULTS[mode][key] : augmentColor(seed));

/** `neutral` as `accentFor` in `./accent` has always drawn it: three greys and white. */
export const NEUTRAL: UiPaletteColor = {
  main: GREY[600],
  light: GREY[400],
  dark: GREY[800],
  contrastText: '#fff',
};

/** The mode and the contrast of a theme: a solved palette brings its own, and its inks read on no other. */
function basisOf({ brandPalette: solved, palette, ...options }: UiThemeOptions): Pick<UiTheme, 'mode' | 'contrast'> {
  const from: Partial<SolvedBrandColors> = solved ?? {};
  const mode = options.mode ?? from.mode ?? 'light';
  const contrast = resolveContrast(options.contrast ?? from.contrast);
  if (solved && (palette?.background || mode !== solved.mode || JSON.stringify(contrast) !== JSON.stringify(resolveContrast(solved.contrast)))) {
    throw new RangeError('@12-apps/ui: `brandPalette` was solved for another mode, contrast or background.');
  }
  return { mode, contrast };
}

/** Each role as the host stated it, else as it was solved, else the package's own. */
function paletteOf({ brandPalette: solved, palette: seeds = {} }: UiThemeOptions, { mode, contrast }: Pick<UiTheme, 'mode' | 'contrast'>): UiPalette {
  const brand = DEFAULT_BRAND[mode];
  const defaults = MODE_DEFAULTS[mode];
  const ground = { palette: { background: { ...defaults.background, ...solved?.background, ...seeds.background } }, contrast };
  /** The role with its colour as a word beside it: what every text of this theme reads. */
  const inked = (role: UiPaletteColor): UiPaletteColor => ({ ...role, ink: inkFor(ground, { ink: role.main, ofRole: true }) });
  const role = (key: Exclude<UiPaletteKey, 'neutral'>, own: (seed?: UiPaletteSeed) => UiPaletteColor): UiPaletteColor =>
    (seeds[key] === undefined && solved?.uiPalette[key]) || inked(own(seeds[key]));

  return {
    ...(solved?.uiPalette ?? { ...defaults, neutral: inked(NEUTRAL), grey: GREY }),
    mode,
    background: ground.palette.background,
    primary: role('primary', (seed = brand.primary) => brandOf(ground, seed)),
    secondary: role('secondary', (seed = brand.secondary) => brandOf(ground, seed)),
    success: role('success', (seed) => semantic(mode, 'success', seed)),
    warning: role('warning', (seed) => semantic(mode, 'warning', seed)),
    info: role('info', (seed) => semantic(mode, 'info', seed)),
    danger: role('danger', (seed) => semantic(mode, 'danger', seed)),
  };
}

const statedFade = ({ captionFade }: UiThemeOptions) => (captionFade === undefined ? {} : { captionFade });

/**
 * Build the theme. Every field is derived here so a host that changes one
 * seed gets every dependent shade recomputed, on both renderers, identically.
 */
export function createUiTheme(options: UiThemeOptions = {}): UiTheme {
  const basis = basisOf(options);
  const density = resolveDensityFactor(options.density, options.densityFactors);
  const spacingUnit = options.spacingUnit ?? densitySpacingUnit(density.factor);

  return {
    ...basis,
    palette: paletteOf(options, basis),
    ...statedFade(options),
    spacing: (units: number) => units * spacingUnit,
    spacingUnit,
    radius: { sm: 2, md: 4, lg: 8, xl: 16, full: 9999, field: options.fieldRadius ?? DEFAULT_FIELD_RADIUS },
    fieldHeight: resolveFieldHeight(options.fieldHeight, densityFieldHeight(density.factor)),
    density,
    typography: {
      fontFamily: options.typography?.fontFamily,
      monospaceFontFamily: options.typography?.monospaceFontFamily,
      sizes: TYPE_SIZES,
      weights: FONT_WEIGHTS,
      heading: HEADING_STEPS,
    },
    zIndex: { appBar: 1100, drawer: 1200, modal: 1300, snackbar: 1400, tooltip: 1500 },
    breakpoints: { ...BREAKPOINTS, ...options.breakpoints },
  };
}

/** The palette slot a house colour name resolves to. */
export type UiPaletteKey = 'primary' | 'secondary' | 'success' | 'warning' | 'info' | 'danger' | 'neutral';

export const DEFAULT_UI_THEME: UiTheme = /* @__PURE__ */ createUiTheme();

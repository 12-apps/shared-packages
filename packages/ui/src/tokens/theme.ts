import { contrastText, DARK_TEXT_PRIMARY, inkOver } from './ink-over';
import { augmentColor, paletteRole } from './palette-role';

/*
  RE-EXPORTED rather than moved out of the public surface. These were published
  from here, and `ink-over.ts` and `palette-role.ts` exist because this file
  reached the 400-line cap — a caller should not have to learn that.
*/
export { augmentColor, contrastText, inkOver, paletteRole };
import { BREAKPOINTS, type UiBreakpoint } from './breakpoints';
import { resolveContrast, type UiContrast, type UiContrastOptions } from './contrast.core';
import { cssLengthToPx, cssTrackingToEm } from './css-units';
import {
  densityFieldHeight,
  densitySpacingUnit,
  resolveDensityFactor,
  type DensityLevel,
  type ResolvedDensity,
} from './density.core';
import { resolveFieldHeight } from './field-height.core';
import { DEFAULT_FIELD_RADIUS } from './field-radius.core';
import { HEADING_SCALE, type HeadingLevel } from './heading-scale';

import type { DeclaredRole } from './declared-role';
import type { SurfaceKeys } from './page-around';
import type { SizeValue } from './vocabulary';

// Re-exported so a caller of `@12-apps/ui/tokens` (or `./theme` directly) gets
// the option types of `UiThemeOptions` without a second import.
export type { DensityLevel, ResolvedDensity, UiContrast, UiContrastOptions };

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
 * 0.3)`, `contrastText` is white wherever white reads at `contrast.large`; then
 * each pair is calculated from the theme's own `contrast` (`paletteRole`).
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

export interface UiPaletteColor {
  main: string;
  light: string;
  /** The shade read as text and as a border on the page. */
  dark: string;
  contrastText: string;
  /**
   * The fill of a hovered or pressed solid, held under `contrastText` at
   * `contrast.text`. `createUiTheme` always sets it; read it with `solidRole`,
   * which computes it for a role stated without one.
   */
  hover?: string;
  /** The colours as the host typed them; read them with `tintOf`, `tintStep` or `declaredPair`, never by hand. */
  declared?: DeclaredRole;
}

export type UiGreyStep = 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900;

export interface UiPalette {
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
  divider: string;
  action: {
    active: string;
    hover: string;
    selected: string;
    disabled: string;
    disabledBackground: string;
    focus: string;
  };
  grey: Record<UiGreyStep, string>;
}

/** One step of the body scale: `fontSize` in px, `lineHeight` as a ratio. */
export interface UiTypeStep {
  fontSize: number;
  lineHeight: number;
}

export type UiFontWeight = 'light' | 'normal' | 'medium' | 'semibold' | 'bold';

export interface UiHeadingStep extends UiTypeStep {
  /** In em, so it scales with the step. `undefined` is "normal". */
  letterSpacing?: number;
  normalWeight: number;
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

export interface UiTheme {
  mode: UiThemeMode;
  palette: UiPalette;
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
  /** The contrast the theme declares, every key resolved (see `./contrast.core`). */
  contrast: UiContrast;
  /** The colours really behind what is drawn, where they are not the page and the paper: a gradient Card's stops. Data: no palette follows it. */
  grounds?: readonly string[];
  /** Those same `grounds` in the colours the theme typed, one for one: what a faint wash or a disabled text has to show as well as. */
  typedOn?: readonly string[];
  /** The `grounds` this theme's palette is calculated on (`./palette-role`'s `onGrounds`). */
  heldOn?: readonly string[];
  /** What any other part paints under its content (a filled Box): `./surface-theme` hands the palette down for it. */
  paintedOn?: SurfaceKeys['paintedOn'];
  washedOn?: SurfaceKeys['washedOn'];
  fromPage?: SurfaceKeys['fromPage'];
  /** Under such `grounds`, the theme of the page around them: what a paper inside goes back to. */
  pageTheme?: UiTheme;
  /** Inside a filled Button, Chip or Badge on native, the ink held on its fill: what `Text`'s `onFill` writes in there. */
  fillInk?: string;
  typography: UiTypography;
  zIndex: { appBar: number; drawer: number; modal: number; snackbar: number; tooltip: number };
  /** MUI's `breakpoints.values`, in px (see `./breakpoints`). */
  breakpoints: Record<UiBreakpoint, number>;
}

/** A seed for one palette slot: a hex `main`, or any subset of the four shades. */
export type UiPaletteSeed = string | Partial<UiPaletteColor>;

export interface UiThemeOptions {
  mode?: UiThemeMode;
  palette?: Partial<{
    primary: UiPaletteSeed;
    secondary: UiPaletteSeed;
    success: UiPaletteSeed;
    warning: UiPaletteSeed;
    info: UiPaletteSeed;
    danger: UiPaletteSeed;
    background: Partial<UiPalette['background']>;
  }>;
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
  /** The ratios the seeded roles and the components' inks are held at. Defaults to WCAG AA. */
  contrast?: UiContrastOptions;
  spacingUnit?: number;
  /** The radius every field is drawn with, in dp. Defaults to {@link DEFAULT_FIELD_RADIUS}. */
  fieldRadius?: number;
  /** The standard field height, in multiples of the default font size. Defaults to 2.5. */
  fieldHeight?: number;
  /** A host's own breakpoints, over MUI's defaults (`./breakpoints`). */
  breakpoints?: Partial<Record<UiBreakpoint, number>>;
}

const ROOT_FONT_PX = 16;

/** The px value as the rem string the web components write. */
export const px = (value: number): string => `${value / ROOT_FONT_PX}rem`;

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

/**
 * The platform's own seeds. The pair `@12-apps/ui`'s Storybook preview and
 * `@12-apps/app-shell`'s `DEFAULT_THEME_TOKENS` both carry — keep the three in
 * step if the design tokens change.
 */
export const DEFAULT_BRAND: Record<UiThemeMode, { primary: string; secondary: string }> = {
  light: { primary: '#6366F1', secondary: '#8B5CF6' },
  dark: { primary: '#818CF8', secondary: '#A78BFA' },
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

/** `neutral` as `accentFor` in `./scales` has always drawn it: three greys and white. */
export const NEUTRAL: UiPaletteColor = {
  main: GREY[600],
  light: GREY[400],
  dark: GREY[800],
  contrastText: '#fff',
};

/** The body scale `Text` renders, in px. `Text.tsx`'s rem map is this, divided by 16. */
export const TYPE_SIZES: Record<SizeValue, UiTypeStep> = {
  xs: { fontSize: 12, lineHeight: 1.2 },
  sm: { fontSize: 14, lineHeight: 1.3 },
  md: { fontSize: 16, lineHeight: 1.5 },
  lg: { fontSize: 18, lineHeight: 1.4 },
  xl: { fontSize: 20, lineHeight: 1.3 },
};

export const FONT_WEIGHTS: Record<UiFontWeight, number> = {
  light: 300,
  normal: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
};

// `HEADING_SCALE` speaks CSS, this theme speaks numbers; `./css-units` is the
// one place that conversion is written.
const HEADING_STEPS = Object.fromEntries(
  Object.entries(HEADING_SCALE).map(([level, metrics]) => [
    level,
    {
      fontSize: cssLengthToPx(metrics.fontSize, ROOT_FONT_PX),
      lineHeight: metrics.lineHeight,
      letterSpacing: cssTrackingToEm(metrics.letterSpacing),
      normalWeight: metrics.normalWeight,
    },
  ]),
) as Record<HeadingLevel, UiHeadingStep>;

export const WEB_FONT_FAMILY = '"Roboto", "Helvetica", "Arial", sans-serif';
export const WEB_MONOSPACE_FONT_FAMILY = 'Monaco, Menlo, "Ubuntu Mono", "Courier New", monospace';

/**
 * Build the theme. Every field is derived here so a host that changes one
 * seed gets every dependent shade recomputed, on both renderers, identically.
 */
export function createUiTheme(options: UiThemeOptions = {}): UiTheme {
  const mode = options.mode ?? 'light';
  const seeds = options.palette ?? {};
  const defaults = MODE_DEFAULTS[mode];
  const contrast = resolveContrast(options.contrast);
  const background = { ...defaults.background, ...seeds.background };
  const density = resolveDensityFactor(options.density, options.densityFactors);
  const spacingUnit = options.spacingUnit ?? densitySpacingUnit(density.factor);

  const role = (seed: UiPaletteSeed): UiPaletteColor => paletteRole(seed, contrast, background.default, background.paper);
  const stock = { ...DEFAULT_BRAND[mode], ...SEMANTIC_DEFAULTS[mode] };
  const seeded = (key: Exclude<UiPaletteKey, 'neutral'>): UiPaletteColor => role(seeds[key] ?? stock[key]);

  const palette: UiPalette = {
    mode,
    primary: seeded('primary'),
    secondary: seeded('secondary'),
    success: seeded('success'),
    warning: seeded('warning'),
    info: seeded('info'),
    danger: seeded('danger'),
    neutral: role(NEUTRAL),
    text: defaults.text,
    background,
    divider: defaults.divider,
    action: defaults.action,
    grey: GREY,
  };

  return {
    mode,
    palette,
    spacing: (units: number) => units * spacingUnit,
    spacingUnit,
    radius: { sm: 2, md: 4, lg: 8, xl: 16, full: 9999, field: options.fieldRadius ?? DEFAULT_FIELD_RADIUS },
    fieldHeight: resolveFieldHeight(options.fieldHeight, densityFieldHeight(density.factor)),
    density,
    contrast,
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

export const DEFAULT_UI_THEME: UiTheme = createUiTheme();

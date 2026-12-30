import { createTheme, type Theme } from '@12-apps/ui/mui/styles';
import {
  DEFAULT_FIELD_HEIGHT,
  DEFAULT_FIELD_RADIUS,
  fieldHeightOverrides,
  fieldOverrides,
  mergeMuiComponents,
  resolveDensityFactor,
  type DensityLevel,
} from '@12-apps/ui/tokens';

import { statedReading, themePalette } from './theme-palette';

// `AppThemeOptions` and its supporting types live in `./theme-options` — see
// that module's own docblock for why. The publicly re-exported ones (this
// package's `react/index.ts` names each) are re-exported here so the import
// path an adopter already writes (`from '@12-apps/app-shell/react'`) is
// unchanged; `ModeSurfaces`/`SemanticTokens` were never part of that public
// surface.
export {
  DEFAULT_THEME_TOKENS,
  type AppThemeOptions,
  type ModeTokens,
  type PaletteOverride,
  type ThemeMode,
} from './theme-options';
import type { AppThemeOptions, ThemeMode } from './theme-options';

/**
 * The shape `mergeMuiComponents` itself takes, derived the same way
 * {@link AppThemeOptions.components} is (see `./theme-options`). The two
 * describe the same runtime shape — MUI's `Components<Theme>` for THIS
 * package's `Theme` — but `createTheme` is overloaded onto a slightly
 * different `Theme` instantiation, so a value typed as one needs this cast to
 * reach the other.
 */
type MergeableComponents = Parameters<typeof mergeMuiComponents>[number];

/**
 * ## THE CORE'S BINDING, not a copy of it
 *
 * The core owns both values and this entry has always published the name, so
 * an earlier change re-exported it here — as `{ ...CORE_SURFACES }`, and then said in
 * this docblock that it was "the same record". A spread is not the same record.
 * `import { DEFAULT_SURFACES } from '@12-apps/app-shell'` and the same name
 * `from '@12-apps/app-shell/react'` were never `===`, and their TYPES differed
 * too: the core's is `as const`, this one was widened to
 * `Record<ThemeMode, string>`.
 *
 * Harmless while every consumer only indexes it, which every consumer audited
 * for this change does. It is the kind of thing that is only ever
 * noticed by the person it breaks — an identity check, a `Map` keyed by the
 * record, a test asserting one against the other — so the copy is gone rather
 * than documented.
 *
 * The widened type went with it, and nothing wanted it: the core's readonly
 * literal indexes by {@link ThemeMode} exactly as well, because `SurfaceMode`
 * IS `'light' | 'dark'`. What it stops allowing is a write, which was never a
 * thing to allow — a host replaces the surface through
 * {@link AppThemeOptions.surface}, not by assigning into the default.
 */
export { DEFAULT_SURFACES } from '../core/brand-palette';

/**
 * Are we running outside production? A missing `densityTheme` fails loudly only here.
 *
 * `process.env.NODE_ENV` is spelled out in full on purpose: that exact
 * expression is what a host bundler's define replaces (Vite in dev and build,
 * webpack, esbuild), and a browser has no `process` to read. A
 * `typeof process` guard would answer "production" in every browser, dev
 * server included. The `catch` covers a host that neither defines it nor has
 * a `process`: no warning, never a crash.
 */
function isDevelopment(): boolean {
  try {
    return process.env.NODE_ENV !== 'production';
  } catch {
    return false;
  }
}

let warnedMissingDensityTheme = false;

/**
 * `density` was set with no {@link AppThemeOptions.densityTheme} to apply it
 * with. {@link createAppTheme} builds the no-density theme regardless — this
 * is only the nudge toward the option that was missing. Development only,
 * once per process: a host that always forgets it does not get spammed on
 * every theme rebuild (every render, in the common case of building the theme
 * inline).
 */
function warnMissingDensityTheme(): void {
  if (!isDevelopment() || warnedMissingDensityTheme) return;
  warnedMissingDensityTheme = true;
  console.warn(
    "createAppTheme: `density` was set but `densityTheme` was not, so no density was applied. " +
      "Pass densityTheme: densityThemeOptions from '@12-apps/ui/tokens' alongside `density` to apply it.",
  );
}

/**
 * Whether an explicit field height differs from the one density derives, and
 * the height that wins — its own function so {@link createAppTheme}'s density
 * branch reads as one thought instead of three chained `?:`/`??`/`!==`.
 */
function effectiveFieldHeight(
  explicitHeight: number | undefined,
  densityHeight: number,
): { height: number; explicitDiffers: boolean } {
  if (explicitHeight === undefined) return { height: densityHeight, explicitDiffers: false };
  return { height: explicitHeight, explicitDiffers: explicitHeight !== densityHeight };
}

/**
 * The density branch of {@link createAppTheme} — one `createTheme()` call, per
 * `@12-apps/ui`'s own `densityThemeOptions` docblock (MUI only runs
 * `createSpacing`/`createTypography` on its FIRST argument). `theme.density`
 * is set afterwards so `useDensity()` and the data views read it. `components`
 * composes, later winning per slot (`mergeMuiComponents`): density's own,
 * then `fieldHeightOverrides` ONLY when an explicit height differs from
 * density's, then the host's own {@link AppThemeOptions.components}.
 *
 * `densityTheme` is the host-supplied implementation
 * ({@link AppThemeOptions.densityTheme}) — this module never imports
 * `densityThemeOptions` itself, only its type.
 */
function densityAppTheme(
  mode: ThemeMode,
  options: AppThemeOptions,
  density: DensityLevel | number,
  densityTheme: NonNullable<AppThemeOptions['densityTheme']>,
  fieldRadius: number,
): Theme {
  const densityOptions = densityTheme(density, options.densityFactors, fieldRadius);
  const { height, explicitDiffers } = effectiveFieldHeight(
    options.fieldHeight,
    densityOptions.fieldHeight ?? DEFAULT_FIELD_HEIGHT,
  );

  const theme = createTheme({
    palette: themePalette(mode, options),
    ...statedReading(options),
    fieldRadius,
    ...densityOptions,
    fieldHeight: height,
    components: mergeMuiComponents(
      densityOptions.components ?? {},
      ...(explicitDiffers ? [fieldHeightOverrides(height)] : []),
      (options.components ?? {}) as MergeableComponents,
    ),
  });
  theme.density = resolveDensityFactor(density, options.densityFactors);
  return theme;
}

/**
 * Build an MUI theme for the given mode using the shared design tokens.
 *
 * `override` lets a white-labelled host swap the palette while keeping every other
 * token identical — MUI's `augmentColor` derives the remaining shades and
 * `contrastText` from `main`, so a tenant hex needs no extra plumbing beyond the
 * legibility correction in `./theme-palette`'s `brandRole`.
 *
 * `components` is the host's, laid over the field-radius overrides — see
 * {@link AppThemeOptions.components} and {@link AppThemeOptions.fieldRadius}.
 *
 * **No {@link AppThemeOptions.density}: unchanged.** Today's code path,
 * byte-for-byte — the release's whole compatibility guarantee. A density
 * WITH a {@link AppThemeOptions.densityTheme} hands off to
 * {@link densityAppTheme}, whose own docblock has that half. A density with
 * no `densityTheme` falls through to this same no-density path and warns
 * once in development — there is no implementation to build it from, and
 * this factory never imports one on its own.
 */
export function createAppTheme(mode: ThemeMode = 'light', options: AppThemeOptions = {}): Theme {
  const { fieldRadius = DEFAULT_FIELD_RADIUS, density, densityTheme } = options;
  if (density !== undefined) {
    if (densityTheme) return densityAppTheme(mode, options, density, densityTheme, fieldRadius);
    warnMissingDensityTheme();
  }

  const { fieldHeight = DEFAULT_FIELD_HEIGHT } = options;
  return createTheme({
    palette: themePalette(mode, options),
    ...statedReading(options),
    fieldRadius,
    fieldHeight,
    // The field corner and height first, the host's own overrides over them.
    components: { ...fieldOverrides(fieldRadius, fieldHeight), ...options.components },
  });
}

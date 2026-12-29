import { createTheme } from '@12-apps/ui/mui/styles';
import type { densityThemeOptions, DensityLevel } from '@12-apps/ui/tokens';

import type { SharedThemeOptions } from './theme-tokens';

// The tokens and the options no renderer owns, under the names they always had.
export {
  DEFAULT_THEME_TOKENS,
  type ModeSurfaces,
  type ModeTokens,
  type PaletteOverride,
  type SemanticTokens,
  type ThemeMode,
} from './theme-tokens';

/**
 * The public shape {@link AppThemeOptions} takes, split out of `./theme` for
 * the same reason `./config.ts` gives its own split: this is mostly DOCTRINE
 * (why each key exists, what it defaults to, what it costs to omit), and that
 * prose pushed `./theme.ts` over the complexity gate's 400-line limit. A type
 * module erases completely at build, so moving it costs the emitted bundle
 * nothing. `./theme` re-exports every name here, so the import path an
 * adopter already writes is unchanged.
 */

/**
 * What `createTheme` accepts under `components`, derived from the function
 * rather than imported.
 *
 * `@12-apps/ui/mui/styles` does not re-export `ThemeOptions`, and reaching past it
 * to `@mui/material/styles` would give this module a second route to MUI that
 * the rest of the package deliberately does not have. Deriving it is also the
 * tighter statement: the type is defined as "whatever the factory below takes",
 * so it cannot drift from it.
 */
type ThemeComponents = NonNullable<Parameters<typeof createTheme>[0]>['components'];

/** What {@link createAppTheme} takes beyond the mode: the shared options, and what only MUI can take. */
export interface AppThemeOptions extends SharedThemeOptions {
  /**
   * The host's own MUI component overrides, merged into the theme this builds.
   *
   * REQUIRED to exist, even though it is optional to pass, and the reason is
   * that a theme is not only a palette. A host arrives here with `styleOverrides`
   * and `defaultProps` of its own — a glass treatment on `MuiAlert`, a radius on
   * `MuiButton` — and before this key the only way to keep them was to not use
   * this factory at all. Which is to say: the factory silently encoded "no host
   * needs component overrides", and that was true of exactly the one host it was
   * extracted from.
   *
   * The failure it produced was the quiet kind. Adopting the shell dropped the
   * overrides with no type error and no test failure — the theme is still a valid
   * theme, the app still renders, and the only symptom is that a component stops
   * looking the way the product designed it, everywhere at once.
   *
   * Merged UNDER nothing: these win. The factory owns the palette (that is what
   * the legibility correction is for), and the host owns how its components are
   * drawn.
   */
  components?: ThemeComponents;
  /**
   * The field corner (px) and height (multiples of the default font size).
   * Default 8px and 2.5rem. `@12-apps/ui`'s fields read both; the factory also
   * puts MUI's own outlined fields, buttons and toggles on them, under any
   * host entry in {@link components}.
   */
  fieldRadius?: number;
  /**
   * See {@link fieldRadius}. An EXPLICIT value here wins over {@link density}'s
   * own derived height everywhere — `theme.fieldHeight` and the
   * `MuiOutlinedInput`/`MuiInputLabel` overrides both follow it. Unset, the
   * height density derives applies; with no density either,
   * `DEFAULT_FIELD_HEIGHT` (2.5), exactly as today.
   */
  fieldHeight?: number;
  /**
   * The theme's density, mirroring `@12-apps/ui`'s own `UiThemeOptions.density`
   * (`density.ts`'s own docblock has the full precedence table). Setting it
   * moves `typography.fontSize`, `theme.spacing(1)` and `theme.fieldHeight`
   * together, carries density's own MUI component overrides, and sets
   * `theme.density` (read by `useDensity()` and the data views). Unset, the
   * theme is byte-identical to today's — the release's compatibility
   * guarantee.
   *
   * **Changes the host-merge semantics of {@link components}.** Unset, a
   * host's entry REPLACES the whole component entry (unchanged, out of scope
   * here). Set, `components` merges by SLOT instead
   * (`@12-apps/ui`'s `mergeMuiComponents`): the README has the full account.
   */
  density?: DensityLevel | number;
  /** A repository's own factor for a named level, overriding the built-in table — see {@link density}. */
  densityFactors?: Partial<Record<DensityLevel, number>>;
  /**
   * The density IMPLEMENTATION: `@12-apps/ui/tokens`'s own `densityThemeOptions`,
   * passed in by the host. This package refers to it only by TYPE
   * (`typeof densityThemeOptions`, this key's own type) — never as a value — so a
   * host that never sets a {@link density} never pulls `density.ts` or any of the
   * `density-overrides*` modules onto its bundle's first paint. Before this key,
   * `createAppTheme` called `densityThemeOptions` directly, and a bundler cannot
   * drop that branch just because it never runs — those modules shipped eagerly
   * to every host, whether or not it renders a density at all.
   *
   * A host that wants density imports `densityThemeOptions` itself and passes it
   * here, alongside {@link density}:
   *
   * ```ts
   * import { densityThemeOptions } from '@12-apps/ui/tokens';
   *
   * createAppTheme('light', { density: 'compact', densityTheme: densityThemeOptions });
   * ```
   *
   * {@link density} with no `densityTheme` builds exactly the no-density theme
   * and `console.warn`s once, in development, naming the missing option — it
   * does NOT throw, and does NOT apply density from anywhere else.
   */
  densityTheme?: typeof densityThemeOptions;
}

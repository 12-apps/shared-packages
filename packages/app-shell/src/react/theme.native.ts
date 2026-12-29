import { createUiTheme, type UiTheme } from '@12-apps/ui/tokens';

import { statedReading, themePalette } from './theme-palette';
import type { SharedThemeOptions, ThemeMode } from './theme-tokens';

export {
  DEFAULT_THEME_TOKENS,
  type ModeTokens,
  type PaletteOverride,
  type SharedThemeOptions,
  type ThemeMode,
} from './theme-tokens';
export { DEFAULT_SURFACES } from '../core/brand-palette';

/**
 * The app's theme on React Native: the web's `createAppTheme`, name for name,
 * building `@12-apps/ui`'s own theme instead of a MUI one.
 *
 * The colours come from the same `./theme-palette`, so one tenant's brand is
 * one colour in the browser and in the app. Two of the web's options are not
 * here: `components` holds MUI overrides, and `densityTheme` keeps density's
 * MUI overrides out of a web bundle. {@link SharedThemeOptions.density} alone
 * applies density on this renderer.
 */
export function createAppTheme(mode: ThemeMode = 'light', options: SharedThemeOptions = {}): UiTheme {
  const { error, divider, ...seeds } = themePalette(mode, options);
  const theme = createUiTheme({
    mode,
    // MUI calls the fourth meaning `error`; the renderer-neutral theme, `danger`.
    palette: { ...seeds, danger: error },
    ...statedReading(options),
    fieldRadius: options.fieldRadius,
    fieldHeight: options.fieldHeight,
    density: options.density,
    densityFactors: options.densityFactors,
  });
  // The one stated colour the neutral theme takes no seed for.
  return divider === undefined ? theme : { ...theme, palette: { ...theme.palette, divider } };
}

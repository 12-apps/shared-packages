import { createTheme, ThemeProvider, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { muiThemeOptionsFrom } from './mui-bridge';
import { isMuiTheme, type ThemeScopeProps } from './ThemeScope.types';
import { isUiTheme } from './UiProvider.types';
import { createUiTheme } from '../tokens/theme';

/**
 * One subtree drawn with another theme: a TV's dark panel inside a light
 * page, a mirror drawn in its device's theme.
 *
 * The web reads the theme from MUI, so a scope is a MUI `ThemeProvider`, and
 * `useUiTheme` under it derives its `UiTheme` from the scoped theme as it does
 * everywhere else. Two things differ from a nested `UiProvider`:
 *
 * - a built MUI `Theme` is mounted as it is, with its component overrides,
 *   instead of being rebuilt from a `UiTheme`;
 * - the scoped theme REPLACES the one around it. MUI spreads a nested object
 *   theme over the outer one, so a key only the outer theme has (a host's
 *   `uiSurfaces`, say) would reach the subtree; handing MUI a function stops
 *   that, and the subtree sees exactly the theme it was given.
 */
export function ThemeScope({ theme, children }: ThemeScopeProps): React.JSX.Element {
  const mui = React.useMemo((): Theme => {
    if (isMuiTheme(theme)) return theme;
    const ui = isUiTheme(theme) ? theme : createUiTheme(theme);
    return createTheme(muiThemeOptionsFrom(ui));
  }, [theme]);
  const replace = React.useCallback(() => mui, [mui]);
  return <ThemeProvider theme={replace}>{children}</ThemeProvider>;
}

ThemeScope.displayName = 'ThemeScope';

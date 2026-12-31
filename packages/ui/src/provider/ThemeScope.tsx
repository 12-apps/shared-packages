import { ThemeContext } from '@emotion/react';
import { createTheme, ThemeProvider, useTheme, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { muiThemeOptionsFrom } from './mui-bridge';
import { isMuiTheme, type ThemeScopeProps, type ThemeScopeTheme } from './ThemeScope.types';
import { isUiTheme } from './UiProvider.types';
import { carryFill } from '../tokens/page-around';
import { createUiTheme } from '../tokens/theme';

const isDevelopment = (): boolean => typeof process !== 'undefined' && process.env?.NODE_ENV !== 'production';

/** The MUI theme a scope mounts: the host's own as it is, or one built from a `UiTheme`. */
function muiThemeOf(theme: ThemeScopeTheme): Theme {
  if (isMuiTheme(theme)) return theme;
  const ui = isUiTheme(theme) ? theme : createUiTheme(theme);
  return createTheme(muiThemeOptionsFrom(ui));
}

/** A theme built with `cssVariables` paints from the page's variables inside a scope: say so once, in development. */
function warnOnCssVariables(theme: Theme): void {
  if (!isDevelopment() || !('vars' in theme) || !theme.vars) return;
  // eslint-disable-next-line no-console -- a dev warning about the theme given has no other channel.
  console.warn(
    'ThemeScope: a theme built with `cssVariables` is not supported. Its styles read the CSS variables the page\'s CssVarsProvider writes, so the subtree paints with the page\'s values.',
  );
}

/** Whether a theme is mounted above: emotion's context holds an empty object without one. */
function useHasOuterTheme(): boolean {
  const outer = React.useContext(ThemeContext);
  return Object.keys(outer).length > 0;
}

/**
 * One subtree drawn with another theme: a TV's dark panel inside a light
 * page, a mirror drawn in its device's theme.
 *
 * The web reads the theme from MUI, so a scope is a MUI `ThemeProvider`, and
 * `useUiTheme` under it derives its `UiTheme` from the scoped theme as it does
 * everywhere else. Three things differ from a nested `UiProvider`:
 *
 * - a built MUI `Theme` is mounted as it is, with its component overrides,
 *   instead of being rebuilt from a `UiTheme`;
 * - the scoped theme REPLACES the one around it. MUI spreads a nested object
 *   theme over the outer one, so a key only the outer theme has (a host's
 *   `uiSurfaces`, say) would reach the subtree; handing MUI a function stops
 *   that. Only the fill of a `Box` around goes on: the words still stand on it.
 *   With no theme above there is nothing to leak, and MUI refuses a function
 *   there, so the object is handed over;
 * - the subtree's inherited CSS ink and font are the scope's own
 *   (`text.primary`, `typography.fontFamily`), set on a `display: contents`
 *   wrapper, so plain text a host draws inside does not take the page's colour.
 *
 * A `theme` function takes the theme around and gives back the scope's, so what
 * it spreads (overrides, the host's keys) goes on, by its own choice.
 */
export function ThemeScope({ theme, children }: ThemeScopeProps): React.JSX.Element {
  const around = useTheme();
  const own = React.useMemo(() => (typeof theme === 'function' ? theme(around) : theme), [theme, around]);
  const mui = React.useMemo(() => muiThemeOf(own), [own]);
  React.useEffect(() => warnOnCssVariables(mui), [mui]);
  const hasOuter = useHasOuterTheme();
  const replace = React.useCallback((outer: Theme) => carryFill(mui, outer), [mui]);
  const ink = React.useMemo(
    (): React.CSSProperties => ({ display: 'contents', color: mui.palette.text.primary, fontFamily: mui.typography.fontFamily }),
    [mui],
  );
  return (
    <ThemeProvider theme={hasOuter ? replace : mui}>
      <div data-theme-scope="" style={ink}>
        {children}
      </div>
    </ThemeProvider>
  );
}

ThemeScope.displayName = 'ThemeScope';

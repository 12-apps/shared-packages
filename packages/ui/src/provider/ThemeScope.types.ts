import type { Theme } from '@mui/material/styles/index.js';
import type * as React from 'react';

import type { UiTheme, UiThemeOptions } from '../tokens/theme';

/**
 * What a web `ThemeScope` takes: the MUI theme the host already builds, or a
 * `UiTheme` (or the options to build one), as `UiProvider` takes.
 */
export type ThemeScopeTheme = Theme | UiTheme | UiThemeOptions;

/** The theme around a web scope, as its `theme` function is handed it: the page's MUI theme, whole. */
export type ThemeScopeOuter = Theme;

export interface ThemeScopeProps {
  /**
   * The theme this subtree draws with, in place of the one around it.
   *
   * A built MUI `Theme` is mounted as it is: its component overrides and any
   * key the host adds to it (`uiSurfaces`, `uiSoftSignal`…) reach the
   * subtree. A `UiTheme`, or its options, is turned into a MUI theme the way
   * `UiProvider` turns it.
   *
   * A MUI theme built with `cssVariables` is not a scope's theme: its styles
   * read CSS variables only a `CssVarsProvider` writes, and a scope mounts
   * none, so the subtree would paint with the variables around it (a
   * development warning says so). Under a page's `CssVarsProvider`,
   * `useColorScheme` inside a scope still reads and sets the page's scheme.
   *
   * Or a function of the theme around, for a subtree that is the page's own
   * with a few roles changed: `(outer) => ({ ...outer, palette: { ...outer.palette, … } })`
   * keeps its component overrides and the host's own keys. It runs again only
   * when the function or the theme around changes, so declare it outside the
   * component, or in a `useCallback`. With no theme above, `outer` is MUI's own.
   */
  theme: ThemeScopeTheme | ((outer: ThemeScopeOuter) => ThemeScopeTheme);
  children: React.ReactNode;
}

/**
 * A built MUI theme, told from a `UiTheme` or its options by the keys only
 * MUI's `createTheme` writes: `shape` and `transitions`.
 */
export const isMuiTheme = (theme: ThemeScopeTheme): theme is Theme =>
  'shape' in theme && 'transitions' in theme;

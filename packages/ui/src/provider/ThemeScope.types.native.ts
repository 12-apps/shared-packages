import type * as React from 'react';

import type { UiTheme, UiThemeOptions } from '../tokens/theme';

/** What a native `ThemeScope` takes: a `UiTheme`, or the options to build one. */
export type ThemeScopeTheme = UiTheme | UiThemeOptions;

/** The theme around a native scope, as its `theme` function is handed it. */
export type ThemeScopeOuter = UiTheme;

export interface ThemeScopeProps {
  /**
   * The theme this subtree draws with, in place of the one around it, or a
   * function of that one: `(outer) => ({ ...outer, palette: { ...outer.palette, … } })`.
   * It runs again only when the function or the theme around changes.
   */
  theme: ThemeScopeTheme | ((outer: ThemeScopeOuter) => ThemeScopeTheme);
  children: React.ReactNode;
}

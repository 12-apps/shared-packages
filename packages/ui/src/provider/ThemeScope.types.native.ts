import type * as React from 'react';

import type { UiTheme, UiThemeOptions } from '../tokens/theme';

/** What a native `ThemeScope` takes: a `UiTheme`, or the options to build one. */
export type ThemeScopeTheme = UiTheme | UiThemeOptions;

export interface ThemeScopeProps {
  /** The theme this subtree draws with, in place of the one around it. */
  theme: ThemeScopeTheme;
  children: React.ReactNode;
}

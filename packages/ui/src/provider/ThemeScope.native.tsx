import * as React from 'react';

import type { ThemeScopeProps } from './ThemeScope.types.native';
import { UiProvider } from './UiProvider.native';
import { seenThrough, type InlineLevel } from '../platform/inline-level';

/**
 * One subtree drawn with another theme. On native the theme is the
 * `UiThemeContext` value `UiProvider` sets, and the nearest one wins, so a
 * scope IS a nested `UiProvider`: no second context.
 */
export function ThemeScope({ theme, children }: ThemeScopeProps): React.JSX.Element {
  return <UiProvider theme={theme}>{children}</UiProvider>;
}

ThemeScope.displayName = 'ThemeScope';
(ThemeScope as InlineLevel).inlineLevel = seenThrough;

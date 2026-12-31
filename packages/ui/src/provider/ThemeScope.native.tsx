import * as React from 'react';

import type { ThemeScopeProps } from './ThemeScope.types.native';
import { UiProvider } from './UiProvider.native';
import { useUiTheme } from './use-ui-theme.native';
import { seenThrough, type InlineLevel } from '../platform/inline-level';

/**
 * One subtree drawn with another theme. On native the theme is the
 * `UiThemeContext` value `UiProvider` sets, and the nearest one wins, so a
 * scope IS a nested `UiProvider`: no second context.
 */
export function ThemeScope({ theme, children }: ThemeScopeProps): React.JSX.Element {
  const outer = useUiTheme();
  const own = React.useMemo(() => (typeof theme === 'function' ? theme(outer) : theme), [theme, outer]);
  return <UiProvider theme={own}>{children}</UiProvider>;
}

ThemeScope.displayName = 'ThemeScope';
(ThemeScope as InlineLevel).inlineLevel = seenThrough;

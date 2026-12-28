import * as React from 'react';

import { wordsAsTyped } from './box-colors';
import { UiThemeContext } from '../../../provider/ui-theme-context';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/** Words on a `fill` that something other than a `Box` paints: they are calculated on it, as in a filled `Box`. No `fill`, the page's. */
export function OnFill({ fill, children }: { fill: string | undefined; children: React.ReactNode }): React.JSX.Element {
  const theme = useUiTheme();
  return <UiThemeContext.Provider value={fill === undefined ? theme : wordsAsTyped(theme, fill)}>{children}</UiThemeContext.Provider>;
}

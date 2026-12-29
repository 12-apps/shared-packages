import * as React from 'react';

import { UiThemeContext } from '../provider/ui-theme-context';
import { useUiTheme } from '../provider/use-ui-theme.native';
import { backOnPage } from '../tokens/page-around';

/** What a dialog or a menu opens in: its paper is the page's, whatever fill it was opened from; `off` where nothing opaque is painted. */
export function OnPage({ children, off }: { children: React.ReactNode; off?: boolean }): React.JSX.Element {
  const theme = useUiTheme();
  return <UiThemeContext.Provider value={off ? theme : backOnPage(theme)}>{children}</UiThemeContext.Provider>;
}

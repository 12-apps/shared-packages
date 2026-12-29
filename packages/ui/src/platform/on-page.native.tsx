import * as React from 'react';

import { UiThemeContext } from '../provider/ui-theme-context';
import { useUiTheme } from '../provider/use-ui-theme.native';
import { backOnPage } from '../tokens/page-around';

/** What a dialog or a menu opens in: its paper is the page's, whatever fill it was opened from. */
export function OnPage({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <UiThemeContext.Provider value={backOnPage(useUiTheme())}>{children}</UiThemeContext.Provider>;
}

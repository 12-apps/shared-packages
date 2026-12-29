import * as React from 'react';

import { UiThemeContext } from '../provider/ui-theme-context';
import { useUiTheme } from '../provider/use-ui-theme.native';
import { backOnPage, onOwnFill } from '../tokens/page-around';

/**
 * What a dialog or a menu opens in: its paper is the page's, whatever fill it was opened from; `off` where nothing opaque
 * is painted, and `fill` where the part paints a fill it does not describe.
 */
export function OnPage({ children, off, fill }: { children: React.ReactNode; off?: boolean; fill?: boolean }): React.JSX.Element {
  const theme = useUiTheme();
  const paper = off ? theme : backOnPage(theme);
  return <UiThemeContext.Provider value={fill ? onOwnFill(theme) : paper}>{children}</UiThemeContext.Provider>;
}

/** A painted surface as {@link OnPage} stands it. */
export const onPage = (surface: React.ReactElement): React.JSX.Element => <OnPage>{surface}</OnPage>;

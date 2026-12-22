import * as React from 'react';

import { CardInkContext } from './card-ink';
import { UiThemeContext } from './ui-theme-context';
import { useUiTheme } from './use-ui-theme.native';

/**
 * WHAT A HOST PUTS ON A FILL WRITES IN THE FILL'S INK (FUT-8028).
 *
 * On the web a node inside a solid chip inherits `color`. React Native has no
 * inheritance, so a host's `<Text>` or `<Icon>` in the slot wrote the page's
 * ink on the brand (black on indigo). Here the page's ink, for the subtree, is
 * the fill's own; a node that states its colour keeps it.
 */
export function OnFill({ ink, children }: { ink: string; children: React.ReactNode }): React.JSX.Element {
  const theme = useUiTheme();
  const value = React.useMemo(
    () => ({ ...theme, palette: { ...theme.palette, text: { ...theme.palette.text, primary: ink } } }),
    [theme, ink],
  );
  return (
    <UiThemeContext.Provider value={value}>
      <CardInkContext.Provider value={null}>{children}</CardInkContext.Provider>
    </UiThemeContext.Provider>
  );
}

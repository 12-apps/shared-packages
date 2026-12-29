import { ThemeContext } from '@emotion/react';
import { THEME_ID, useTheme, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { wordsAsTyped } from './box-colors';

/**
 * The theme context a painted surface gives its content: the one around it, untouched, where `contents` is what its MUI
 * theme already is; else `contents`, in MUI's own slot where the host scopes it beside another library's theme.
 */
export function useInside(contents: Theme, muiTheme: Theme): object {
  const outer = React.useContext(ThemeContext);
  return React.useMemo(() => {
    if (contents === muiTheme) return outer;
    return THEME_ID in outer ? { ...outer, [THEME_ID]: contents } : contents;
  }, [outer, contents, muiTheme]);
}

/** Words on a `fill` that something other than a `Box` paints: they are calculated on it, as in a filled `Box`. No `fill`, the page's. */
export function OnFill({ fill, children }: { fill: string | undefined; children: React.ReactNode }): React.JSX.Element {
  const theme = useTheme();
  return <ThemeContext.Provider value={useInside(fill === undefined ? theme : wordsAsTyped(theme, fill), theme)}>{children}</ThemeContext.Provider>;
}

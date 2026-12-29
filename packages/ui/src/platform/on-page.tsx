import { ThemeContext } from '@emotion/react';
import { THEME_ID, useTheme, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { backOnPage } from '../tokens/page-around';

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

/** What a dialog or a menu opens in: its paper is the page's, whatever fill it was opened from. */
export function OnPage({ children }: { children: React.ReactNode }): React.JSX.Element {
  const theme = useTheme();
  return <ThemeContext.Provider value={useInside(backOnPage(theme), theme)}>{children}</ThemeContext.Provider>;
}

/** An overlay as {@link OnPage} opens it. */
export const onPage = (overlay: React.ReactElement): React.JSX.Element => <OnPage>{overlay}</OnPage>;

import { ThemeContext } from '@emotion/react';
import { THEME_ID, useTheme, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { backOnPage, onOwnFill } from '../tokens/page-around';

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

/**
 * What a dialog or a menu opens in: its paper is the page's, whatever fill it was opened from; `off` where nothing opaque
 * is painted, and `fill` where the part paints a fill it does not describe.
 */
export function OnPage({ children, off, fill }: { children: React.ReactNode; off?: boolean; fill?: boolean }): React.JSX.Element {
  const theme = useTheme();
  const paper = off ? theme : backOnPage(theme);
  return <ThemeContext.Provider value={useInside(fill ? onOwnFill(theme) : paper, theme)}>{children}</ThemeContext.Provider>;
}

/** An overlay as {@link OnPage} opens it. */
export const onPage = (overlay: React.ReactElement): React.JSX.Element => <OnPage>{overlay}</OnPage>;

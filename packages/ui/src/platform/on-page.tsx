import { ThemeContext } from '@emotion/react';
import { THEME_ID, useTheme, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { paintedBy, type PartPaint } from '../tokens/page-around';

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

/** Content that reads `contents`, handed by a surface whose own theme is `muiTheme` ({@link useInside}). */
export function Inside({ contents, muiTheme, children }: { contents: Theme; muiTheme: Theme; children: React.ReactNode }): React.JSX.Element {
  return <ThemeContext.Provider value={useInside(contents, muiTheme)}>{children}</ThemeContext.Provider>;
}

/**
 * What a dialog or a menu opens in: its paper is the page's, whatever fill it was opened from. A part that paints no such
 * paper says what it does paint: `off`, `veil` or `fill` ({@link PartPaint}).
 */
export function OnPage({ children, ...paint }: PartPaint & { children: React.ReactNode }): React.JSX.Element {
  const theme = useTheme();
  return <ThemeContext.Provider value={useInside(paintedBy(theme, paint), theme)}>{children}</ThemeContext.Provider>;
}

/** An overlay as {@link OnPage} opens it. */
export const onPage = (overlay: React.ReactElement): React.JSX.Element => <OnPage>{overlay}</OnPage>;

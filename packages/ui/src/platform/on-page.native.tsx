import * as React from 'react';

import { ownWords } from './words-around';
import { UiThemeContext } from '../provider/ui-theme-context';
import { useUiTheme } from '../provider/use-ui-theme.native';
import { paintedBy, type PartPaint } from '../tokens/page-around';

/**
 * What a dialog or a menu opens in: its paper is the page's, whatever fill it was opened from. A part that paints no such
 * paper says what it does paint: `off`, `veil` or `fill` ({@link PartPaint}). The words inside are the part's own, unless it
 * `letsThrough` what the container around it says about the caller's.
 */
export function OnPage({ children, letsThrough, ...paint }: PartPaint & { children: React.ReactNode; letsThrough?: boolean }): React.JSX.Element {
  const theme = useUiTheme();
  return <UiThemeContext.Provider value={paintedBy(theme, paint)}>{letsThrough ? children : ownWords(children)}</UiThemeContext.Provider>;
}

/** A painted surface as {@link OnPage} stands it. */
export const onPage = (surface: React.ReactElement): React.JSX.Element => <OnPage>{surface}</OnPage>;

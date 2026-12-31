import * as React from 'react';

import { inverseColors, inverseInks, turnedMode } from '../../../tokens/inverse';
import { seenThrough, type InlineLevel } from '../../../platform/inline-level';
import { ownWords } from '../../../platform/words-around';
import { UiThemeContext } from '../../../provider/ui-theme-context';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { backOnPage } from '../../../tokens/page-around';
import type { UiTheme } from '../../../tokens/theme';

/** The outer theme with its palette turned over for the inverse ground, as the web's. */
export function inverseUiTheme(outer: UiTheme): UiTheme {
  const { ground, ink } = inverseColors(outer);
  const mode = turnedMode(outer);
  return {
    ...outer,
    mode,
    palette: { ...outer.palette, mode, labelInk: ink, background: { default: ground, paper: ground }, ...inverseInks(ink) },
  };
}

/** Everything inside reads the inverse palette. */
export function InverseTheme({ children }: { children: React.ReactNode }): React.JSX.Element {
  const outer = useUiTheme();
  const theme = React.useMemo(() => inverseUiTheme(backOnPage(outer)), [outer]);
  return <UiThemeContext.Provider value={theme}>{ownWords(children)}</UiThemeContext.Provider>;
}

(InverseTheme as InlineLevel).inlineLevel = seenThrough;

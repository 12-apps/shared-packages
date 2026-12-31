import * as React from 'react';

import { wordsAsTyped } from './box-colors';
import { ownWords } from '../../../platform/words-around';
import { UiThemeContext } from '../../../provider/ui-theme-context';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { paintedBy } from '../../../tokens/page-around';

/** Words on a `fill` that something other than a `Box` paints: they are calculated on it, as in a filled `Box`. No `fill`: a wash, or a grey. */
export function OnFill({ fill, children }: { fill: string | undefined; children: React.ReactNode }): React.JSX.Element {
  const theme = useUiTheme();
  return <UiThemeContext.Provider value={fill === undefined ? paintedBy(theme, { veil: true }) : wordsAsTyped(theme, fill)}>{ownWords(children)}</UiThemeContext.Provider>;
}

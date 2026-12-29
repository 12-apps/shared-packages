import { ThemeContext } from '@emotion/react';
import { useTheme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { wordsAsTyped } from './box-colors';
import { paintedBy } from '../../../tokens/page-around';
import { useInside } from '../../../platform/on-page';

/** Words on a `fill` that something other than a `Box` paints: they are calculated on it, as in a filled `Box`. No `fill`: a wash, or a grey; `own`, one it does not describe. */
export function OnFill({ fill, own, children }: { fill: string | undefined; own?: boolean; children: React.ReactNode }): React.JSX.Element {
  const theme = useTheme();
  return <ThemeContext.Provider value={useInside(fill === undefined ? paintedBy(theme, { veil: true, fill: own }) : wordsAsTyped(theme, fill), theme)}>{children}</ThemeContext.Provider>;
}

import { ThemeContext } from '@emotion/react';
import { useTheme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { wordsAsTyped } from './box-colors';
import { paintedBy } from '../../../tokens/page-around';
import { useInside } from '../../../platform/on-page';

/** Words on a `fill` that something other than a `Box` paints: they are calculated on it, as in a filled `Box`. No `fill`: a wash, or a grey no one describes. */
export function OnFill({ fill, children }: { fill: string | undefined; children: React.ReactNode }): React.JSX.Element {
  const theme = useTheme();
  return <ThemeContext.Provider value={useInside(fill === undefined ? paintedBy(theme, { veil: true }) : wordsAsTyped(theme, fill), theme)}>{children}</ThemeContext.Provider>;
}

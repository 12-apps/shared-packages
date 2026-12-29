import type { Theme } from '@mui/material/styles/index.js';

import type { ContainerRange } from './box-below';
import { asked, rangeOf } from './box-query';

/** The query for everywhere an entry does NOT hold. With no such container it matches nothing, as `belowQuery` does. */
export const outsideQuery = (theme: Theme, range: ContainerRange): string => {
  const holds = rangeOf(theme, range);
  return `${asked(range)}not ${range.from === undefined || range.width === undefined ? holds : `(${holds})`}`;
};

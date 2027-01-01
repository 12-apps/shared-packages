import type { Theme } from '@mui/material/styles/index.js';

import { softLineColor } from './soft-line';

/** The web's soft line: the brand's colour at rest, the words' own ink under the pointer. */
export const softLineSx = (theme: Theme): object => ({
  textDecoration: 'underline',
  textDecorationColor: softLineColor(theme),
  '&:hover': { textDecorationColor: 'inherit' },
});

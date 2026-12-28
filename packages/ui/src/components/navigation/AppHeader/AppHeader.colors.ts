import { decomposeColor } from '@mui/material/styles/index.js';

import { gradientWith, highlightWith } from './AppHeader.colors.core';

export { initialsOf } from './AppHeader.colors.core';

/** The seed's companion stop; the arithmetic is in `AppHeader.colors.core.ts`. */
export function highlightOf(seed: string): string {
  return highlightWith(seed, decomposeColor);
}

/** The mark's fill: the seed, running into its derived highlight. */
export function brandGradient(seed: string): string {
  return gradientWith(seed, decomposeColor);
}

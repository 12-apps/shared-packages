import type { Theme } from '@mui/material/styles/index.js';

import { containerIdent } from './box-below';
import { rem } from '../../../tokens/relative';

/**
 * The container query a `below` writes (web only): `width <` the width, so
 * "under 900" is exactly that (no `899.98`), asked of the container it names
 * or, with no name, of the nearest one. The width goes through `rem` like
 * every design px, so the line moves with the type scale. `Box`, `CornerSeal`,
 * `Text` and `Button` write this one key.
 */
export function belowQuery(theme: Theme, { width, container }: { width: number; container?: string }): string {
  const name = container === undefined ? '' : `${containerIdent(container)} `;
  return `@container ${name}(width < ${rem(theme, width)})`;
}

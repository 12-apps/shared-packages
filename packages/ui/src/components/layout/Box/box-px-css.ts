import type { Theme } from '@mui/material/styles/index.js';

import { parsePx, pxAsDp, type BoxPx } from './box-px';
import { rem } from '../../../tokens/relative';

/** A web length: `px(N)` as that very px, a plain number as design px through the theme's type scale. */
export function lengthCss(theme: Theme, length: number | BoxPx): string {
  const px = parsePx(length);
  return px === null ? rem(theme, pxAsDp(length)) : `${px}px`;
}

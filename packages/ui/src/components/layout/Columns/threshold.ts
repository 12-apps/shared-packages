import type { Theme } from '@mui/material/styles/index.js';

import { rem } from '../../../tokens/relative';

/** The root font size in px, which a `rem` length is a multiple of; 16 where none is computed. */
const rootFontPx = (node: Element): number =>
  Number.parseFloat(node.ownerDocument.defaultView?.getComputedStyle(node.ownerDocument.documentElement).fontSize ?? '') || 16;

/** `from` in px as drawn: through `rem`, as every design length here is, so a larger base font raises it. */
export const thresholdPx = (theme: Theme, from: number, node: Element): number => Number.parseFloat(rem(theme, from)) * rootFontPx(node);

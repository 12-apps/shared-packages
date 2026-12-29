import { alpha } from './color';

/** A ring `width` wide right around a box, as a CSS shadow: `share` of `color`, with no blur. */
export const ringShadow = (color: string, width: string, share: number): string =>
  `0 0 0 ${width} ${alpha(color, share)}`;

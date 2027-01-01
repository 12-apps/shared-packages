import { blend, isReadable } from './color';
import { SOFT_SIGNAL_OPACITY } from './surfaces.core';

/**
 * `softSignal`'s default ground, for a renderer with no MUI theme: `main` laid over the opaque `paper`, so what is behind
 * the part never shows through. What an unsolved role paints there; a colour that cannot be read leaves the paper.
 */
export const flatTint = (paper: string, main: string): string =>
  [paper, main].every(isReadable) ? blend(paper, main, SOFT_SIGNAL_OPACITY) : paper;

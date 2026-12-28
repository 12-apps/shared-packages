import * as React from 'react';

import type { BoxGrid } from './box-grid';
import { fontScaleNow, listenToNothing, listenToWindow } from './box-window.native';

const unscaled = (): number => 1;

/**
 * What an `em` is worth to a grid's columns: the body text at the size the
 * device draws it. Only a grid that counts its columns in `em` listens for the
 * reader changing that size; no other box redraws for it.
 */
export function useColumnEm(grid: BoxGrid | null, bodySize: number): number {
  const counts = grid !== null && 'min' in grid.columns && typeof grid.columns.min === 'string';
  const scale = counts ? fontScaleNow : unscaled;
  return bodySize * React.useSyncExternalStore(counts ? listenToWindow : listenToNothing, scale, scale);
}

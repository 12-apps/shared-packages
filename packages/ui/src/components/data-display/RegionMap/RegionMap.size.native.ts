import type { DimensionValue, View } from 'react-native';

import type { PlaneBox } from './RegionMap.helpers';

export interface BoxSize {
  width: number;
  height: number;
}

/**
 * What a mounted view measures, read AT ONCE: in a layout effect it is the size
 * the commit just made, before it is seen. `null` where nothing is laid out
 * yet: `onLayout` says it later.
 */
export function sizeOf(node: Pick<View, 'offsetWidth' | 'offsetHeight'> | null): BoxSize | null {
  return node?.offsetWidth ? { width: node.offsetWidth, height: node.offsetHeight } : null;
}

export const sameSize = (a: BoxSize, b: BoxSize | null | undefined): boolean => a.width === b?.width && a.height === b.height;

const ROOT_PX = 16;

type Window = BoxSize & { fontScale: number };

const ofFont = (value: number, window: Window): number => value * ROOT_PX * window.fontScale;
const ofHeight = (value: number, window: Window): number => (value / 100) * window.height;

const UNITS = new Map<string, (value: number, window: Window) => DimensionValue>([
  ['px', (value) => value],
  ['rem', ofFont],
  ['em', ofFont],
  ['vh', ofHeight],
  ['dvh', ofHeight],
  ['svh', ofHeight],
  ['lvh', ofHeight],
  ['vw', (value, window) => (value / 100) * window.width],
  ['%', (value) => `${value}%`],
]);

/**
 * The drawing's cap: the web takes any CSS length, a device takes numbers.
 * `rem` follows the reader's font scale, as every length here does; `%` is the
 * parent's width, as the web's `max-width` is. A length that is none of these
 * (`calc(…)`, `min(…)`) caps nothing.
 */
export function capOf(maxHeight: string | undefined, window: Window): DimensionValue | undefined {
  const [, amount, unit = ''] = /^\s*(\d*\.?\d+)\s*([a-z%]*)\s*$/i.exec(maxHeight ?? '') ?? [];
  return UNITS.get(unit.toLowerCase())?.(Number(amount), window);
}

/**
 * The square the drawing shows for a view that is not one: the whole of it, in
 * the middle, as an SVG fits its `viewBox`. Everything laid over the drawing
 * then reads the same square.
 */
export function squareOf(view: PlaneBox): PlaneBox {
  const side = Math.max(view.spanX, view.spanY);
  return {
    minX: view.minX - (side - view.spanX) / 2,
    minY: view.minY - (side - view.spanY) / 2,
    spanX: side,
    spanY: side,
  };
}

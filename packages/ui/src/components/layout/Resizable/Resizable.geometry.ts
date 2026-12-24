import type { ResizableVariant, ResizeHandle } from './Resizable.base';

/** One axis's clamp, in the px a drag runs in. */
export interface Axis {
  min: number;
  max: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Bounds {
  width: Axis;
  height: Axis;
}

export const defaultHandles = (variant: ResizableVariant): ResizeHandle[] => {
  switch (variant) {
    case 'horizontal':
      return ['right'];
    case 'vertical':
      return ['bottom'];
    default:
      return ['right', 'bottom', 'bottomRight'];
  }
};

const HORIZONTAL_GROW: readonly ResizeHandle[] = ['right', 'topRight', 'bottomRight'];
const HORIZONTAL_SHRINK: readonly ResizeHandle[] = ['left', 'topLeft', 'bottomLeft'];
const VERTICAL_GROW: readonly ResizeHandle[] = ['bottom', 'bottomLeft', 'bottomRight'];
const VERTICAL_SHRINK: readonly ResizeHandle[] = ['top', 'topLeft', 'topRight'];

const clamp = (value: number, { min, max }: Axis): number =>
  Math.max(min, Math.min(max, value));

/**
 * A handle on the right or bottom edge grows the box by the drag distance; one on
 * the left or top shrinks it by the same amount, because the opposite edge is
 * what stays put. A handle on neither edge of this axis leaves it alone.
 */
const alongAxis = (
  handle: ResizeHandle,
  grow: readonly ResizeHandle[],
  shrink: readonly ResizeHandle[],
  start: number,
  delta: number,
  bounds: Axis,
): number => {
  if (grow.includes(handle)) return clamp(start + delta, bounds);
  if (shrink.includes(handle)) return clamp(start - delta, bounds);
  return start;
};

export const resizedTo = (
  handle: ResizeHandle,
  delta: { x: number; y: number },
  start: Size,
  bounds: Bounds,
): Size => ({
  width: alongAxis(handle, HORIZONTAL_GROW, HORIZONTAL_SHRINK, start.width, delta.x, bounds.width),
  height: alongAxis(
    handle,
    VERTICAL_GROW,
    VERTICAL_SHRINK,
    start.height,
    delta.y,
    bounds.height,
  ),
});

/** Which side of the box the handle is on, along each axis; `null` when it spans that axis. */
export const sidesOf = (handle: ResizeHandle) => ({
  x: HORIZONTAL_GROW.includes(handle) ? ('right' as const) : HORIZONTAL_SHRINK.includes(handle) ? ('left' as const) : null,
  y: VERTICAL_GROW.includes(handle) ? ('bottom' as const) : VERTICAL_SHRINK.includes(handle) ? ('top' as const) : null,
});

/** Which of the box's two sizes the handle moves. */
export const movedAxes = (handle: ResizeHandle) => {
  const { x, y } = sidesOf(handle);
  return { width: x !== null, height: y !== null };
};

/** How far one step with no pointer goes: `share` of the way from min to max, and at least 1. */
const stepOf = ({ min, max }: Axis, share: number): number => Math.max(1, Math.round((max - min) * share));

/**
 * One step with no pointer: `1` makes the box larger and `-1` smaller, by
 * `share` of the way from min to max, whichever way the handle goes for it.
 */
export const steppedTo = (
  handle: ResizeHandle,
  direction: 1 | -1,
  start: Size,
  bounds: Bounds,
  share: number,
): Size => {
  const { x, y } = sidesOf(handle);
  const step = (axis: Axis) => stepOf(axis, share) * direction;
  const delta = {
    x: x === 'left' ? -step(bounds.width) : step(bounds.width),
    y: y === 'top' ? -step(bounds.height) : step(bounds.height),
  };
  return resizedTo(handle, delta, start, bounds);
};

/** The way each arrow points. */
const ARROWS: Record<string, { x: number; y: number }> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

/**
 * One arrow on a handle: the handle goes the way the arrow points, as a drag
 * does, by the same step as `steppedTo`. `null` for any other key, and for an
 * arrow along an axis the handle does not move.
 */
export const nudgedTo = (handle: ResizeHandle, key: string, start: Size, bounds: Bounds, share: number): Size | null => {
  const arrow = ARROWS[key];
  const moved = movedAxes(handle);
  if (!arrow || !(arrow.x === 0 ? moved.height : moved.width)) return null;
  const delta = { x: arrow.x * stepOf(bounds.width, share), y: arrow.y * stepOf(bounds.height, share) };
  return resizedTo(handle, delta, start, bounds);
};

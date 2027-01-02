import { shadowAt, shadowCss, type UiShadow } from '../../../tokens/shadow';
import type { DraggableBaseProps, DraggableDrop, DraggableGap, DraggableLook, DraggableSize, DraggableSpot } from './Draggable.base';

/** How far a pointer travels, in px and in a straight line, before its press is a drag (web). */
export const DRAGGABLE_SLOP = 6;

/** The shadow `lifted` casts: the same black on every theme. */
export const DRAGGABLE_SHADOW: UiShadow = {
  offsetX: 0,
  offsetY: 12,
  blurRadius: 18,
  spreadDistance: 0,
  color: shadowAt(0.3),
};

/** That shadow in the children's own shape, as a CSS `filter`. */
export const DRAGGABLE_SHADOW_FILTER = `drop-shadow(${shadowCss(DRAGGABLE_SHADOW)})`;

/** The corner of a box, in the screen's own units. */
export interface Corner {
  left: number;
  top: number;
}

/** A box as it was pressed. */
export type PressedBox = Corner & DraggableSize;

/** A size from its two sides. */
export const sizeOf = (width: number, height: number): DraggableSize => ({ width, height });

/** The box a browser measured, and nothing else of its rect. */
export const boxOf = ({ left, top, width, height }: PressedBox): PressedBox => ({ left, top, width, height });

/** One gap, said at both widths. */
const gapsOf = (gap: DraggableGap): { xs: number; sm: number } =>
  typeof gap === 'number' ? { xs: gap, sm: gap } : gap;

/** What places the box at rest, with nothing left unsaid. */
export interface Resting {
  spot: DraggableSpot;
  size: DraggableSize;
  margin: number;
  sideGap: { xs: number; sm: number };
  foot: number | string;
}

export const restingOf = ({ spot, size, margin = 0, sideGap = 0, foot = 0 }: DraggableBaseProps): Resting => ({
  spot,
  size,
  margin,
  sideGap: gapsOf(sideGap),
  foot,
});

/** The low edge wins: of a box larger than its room, the top left stays in sight. */
const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

/** A share, whatever a host kept: 0 for what is no number, as the 0 / 0 of a box as wide as the screen. */
export const shareOf = (value: number): number => (Number.isNaN(value) ? 0 : clamp(value, 0, 1));

function keptOnScreen(box: PressedBox, margin: number, screen: DraggableSize): Corner {
  return {
    left: clamp(box.left, margin, screen.width - box.width - margin),
    top: clamp(box.top, margin, screen.height - box.height - margin),
  };
}

/** Where a drag has taken the box that was pressed, kept on the screen: what a release there reports. */
export function dropAt(
  pressed: PressedBox,
  travel: { dx: number; dy: number },
  margin: number,
  screen: DraggableSize,
): DraggableDrop {
  const { width, height } = pressed;
  const moved = { left: pressed.left + travel.dx, top: pressed.top + travel.dy, width, height };
  return { ...keptOnScreen(moved, margin, screen), width, height, screen };
}

/** Where the box is DRAWN for that drop: there, or as `draggedSize` centred on it and kept on the screen too. */
export function drawnAt(drop: DraggableDrop, draggedSize: DraggableSize | undefined, margin: number): Corner {
  if (!draggedSize) return { left: drop.left, top: drop.top };
  const centred = {
    left: drop.left + (drop.width - draggedSize.width) / 2,
    top: drop.top + (drop.height - draggedSize.height) / 2,
    ...draggedSize,
  };
  return keptOnScreen(centred, margin, drop.screen);
}

/** The look of a box that is itself a control, by whether it is being dragged. */
export const lookOf = (look: DraggableBaseProps['look'], dragging: boolean): DraggableLook =>
  (typeof look === 'function' ? look({ dragging }) : look) ?? {};

/** The edge that holds a box at rest, if one does. */
export function heldBy(x: number | 'center'): 'left' | 'right' | null {
  if (x === 'center') return null;
  if (shareOf(x) === 0) return 'left';
  return shareOf(x) === 1 ? 'right' : null;
}

/** The top of a box at rest, counted on `screen`: a share of the room its height leaves, never under the foot. */
export function restingTop({ spot, size, margin }: Resting, foot: number, screen: DraggableSize): number | null {
  if (spot.y === undefined) return null;
  const share = (screen.height - size.height - 2 * margin) * shareOf(spot.y) + margin;
  return Math.max(margin, Math.min(share, screen.height - foot - size.height));
}

/** The left of a box at rest between the two edges. */
export const restingLeft = (x: number, width: number, screen: DraggableSize): number =>
  Math.max(0, (screen.width - width) * shareOf(x));

/** The corner of a box at rest, drawn `drawn` large, on a renderer that cannot ask where a view is. */
export function restingCorner(
  resting: Resting,
  drawn: DraggableSize,
  { foot, gap, screen }: { foot: number; gap: number; screen: DraggableSize },
): Corner {
  const { x } = resting.spot;
  const edge = heldBy(x);
  const left = (): number => {
    if (edge === 'left') return gap;
    if (edge === 'right') return screen.width - gap - drawn.width;
    return x === 'center' ? (screen.width - drawn.width) / 2 : restingLeft(x, resting.size.width, screen);
  };
  return { left: left(), top: restingTop(resting, foot, screen) ?? screen.height - foot - drawn.height };
}

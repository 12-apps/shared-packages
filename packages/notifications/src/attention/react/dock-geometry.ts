/**
 * The dock's sums: where it rests and the spot that is remembered. Numbers
 * only, for a browser and a phone alike; the drag, and the screen it is kept
 * on, are `Draggable`'s.
 *
 * A spot is kept as SHARES of the screen (0 to 1), never as pixels, so one kept
 * on a tall screen is still on the screen once it is turned or resized.
 */
import type { AttentionDockPosition } from './preferences';

interface ScreenSize {
  readonly width: number;
  readonly height: number;
}

/** The gap between the dock and the screen's edge. */
export const EDGE_GAP_PX = 16;
/** The button's height plus its margins: the part of the screen a stored height may not use. */
export const RESTING_SPAN_PX = 80;

/** Where a tab nobody dragged rests: halfway down the right edge. */
export const TAB_REST: AttentionDockPosition = { side: 'right', y: 0.5 };

/**
 * Where an unmoved dock rests: the foot's right corner, its centre, or a spot
 * on a side's edge — `{ side: 'right', y: 0.5 }` is halfway down the right edge.
 */
export type AttentionDockRest = 'right' | 'center' | AttentionDockPosition;

/** Where a drag let go of the box, in px: its top-left corner, and the size it was pressed at. */
interface DockDrop {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** The spot a drop is remembered as: the nearer side, and the height as a share of what `span` leaves. */
export function spotOfDrop(
  drop: DockDrop,
  { margin, span }: { readonly margin: number; readonly span: number },
  screen: ScreenSize,
): AttentionDockPosition {
  return {
    side: drop.left + drop.width / 2 < screen.width / 2 ? 'left' : 'right',
    y: clamp((drop.top - margin) / Math.max(1, screen.height - span), 0, 1),
  };
}

/**
 * The dock's sums: where a drag may take it and the spot that is remembered.
 * Numbers only, for a browser and a phone alike; the screen's size comes from
 * `./screen-size`, one file per platform.
 *
 * A spot is kept as SHARES of the screen (0 to 1), never as pixels, so one kept
 * on a tall screen is still on the screen once it is turned or resized.
 */
import type { AttentionDockPosition } from './preferences';

export interface ScreenSize {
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

/** A box's top-left corner, in px. */
export interface DockCorner {
  readonly left: number;
  readonly top: number;
}

/** Where a drag let go of the box, in px: its top-left corner, and the size it was pressed at. */
export interface DockDrop extends DockCorner {
  readonly width: number;
  readonly height: number;
}

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** A dragged box kept on the screen, `margin` from every edge. */
export function keptOnScreen(box: DockDrop, margin: number, screen: ScreenSize): DockCorner {
  return {
    left: clamp(box.left, margin, screen.width - box.width - margin),
    top: clamp(box.top, margin, screen.height - box.height - margin),
  };
}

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

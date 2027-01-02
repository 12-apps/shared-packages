/**
 * WHICH SIDE OF ITS ANCHOR A PANEL STANDS ON, AND HOW TALL IT MAY BE THERE.
 *
 * The arithmetic only, with no renderer in it: the web `Popover` and
 * `use-anchored-panel.native.ts` both ask it, so the two stand alike.
 */
import type { AnchorOrigin, AnchorRect, BoxSize, VerticalEdge } from './anchor-placement';

/** Whether a panel is kept to the room on its side; `from` is the least room it is kept to. */
export type PanelFit = boolean | { from: number };

export interface AnchorSide {
  anchor: AnchorRect;
  window: BoxSize;
  anchorOrigin: AnchorOrigin;
  transformOrigin: AnchorOrigin;
  edgeGap: number;
  /** The gap to the anchor: down when positive. A flip mirrors it. */
  offsetY?: number | undefined;
  /** The corners are written for an anchor in the window's upper half: one in the lower half mirrors them. */
  flip?: boolean | undefined;
  fit?: PanelFit | undefined;
  /** What the panel's own border adds to its content, top and bottom together. */
  border?: number | undefined;
}

export interface AnchorStand {
  anchorOrigin: AnchorOrigin;
  transformOrigin: AnchorOrigin;
  offsetY: number;
  /** How tall the panel may be, border included; absent when nothing but the window caps it. */
  maxHeight?: number;
}

const MIRROR: Record<VerticalEdge, VerticalEdge> = { top: 'bottom', bottom: 'top' };
const mirrored = (corner: AnchorOrigin): AnchorOrigin => ({ ...corner, vertical: MIRROR[corner.vertical] });

/** The room from the anchor's point to the window's edge the panel grows to. */
function roomFor(side: AnchorSide, stand: AnchorStand): number {
  const { anchor, window, edgeGap } = side;
  const point = anchor.y + (stand.anchorOrigin.vertical === 'bottom' ? anchor.height : 0) + stand.offsetY;
  return Math.max(0, stand.transformOrigin.vertical === 'bottom' ? point - edgeGap : window.height - edgeGap - point);
}

/** The side by the half of the window the anchor's top is in, never by what the panel holds: it stays put as it grows. */
export function standBySide(side: AnchorSide): AnchorStand {
  const { anchor, window, anchorOrigin, transformOrigin, offsetY = 0, flip = false, fit = false, border = 0 } = side;
  const stand =
    flip && anchor.y >= window.height / 2
      ? { anchorOrigin: mirrored(anchorOrigin), transformOrigin: mirrored(transformOrigin), offsetY: -offsetY }
      : { anchorOrigin, transformOrigin, offsetY };
  if (fit === false) return stand;
  const room = roomFor(side, stand);
  return fit === true || room >= fit.from ? { ...stand, maxHeight: room + border } : stand;
}

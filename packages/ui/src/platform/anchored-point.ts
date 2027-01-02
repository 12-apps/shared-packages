/**
 * THE POINT A WEB PANEL IS HELD TO, read from the page: the anchor's box as MUI finds it, the side `anchor-side.ts`
 * picks, and the room there. Every length in here is measured in the window, in px as drawn: none is a design size.
 */
import type { AnchorOrigin, AnchorRect } from './anchor-placement';
import { type PanelFit, standBySide } from './anchor-side';

interface Corner {
  vertical: 'top' | 'center' | 'bottom' | number;
  horizontal: 'left' | 'center' | 'right' | number;
}

type Measured = Pick<Element, 'getBoundingClientRect'>;

export interface PointAnchoring {
  anchorEl?: Measured | (() => Measured | null | undefined) | null | undefined;
  anchorReference?: string | undefined;
  anchorPosition?: { top: number; left: number } | undefined;
  anchorOrigin?: Corner | undefined;
  transformOrigin?: Corner | undefined;
}

export interface PointRequest {
  flip?: boolean | undefined;
  fit?: PanelFit | undefined;
  /** Where the panel's edge stands across the window; `null` is the anchor's own. */
  anchorX?: (() => number | null) | undefined;
  /** The least room to the window's edges. */
  edge: number;
  /** The gap to the anchor. */
  away: number;
  /** What the panel's own border adds to its content, top and bottom together. */
  trim: number;
}

export interface AnchoredPoint {
  position: { top: number; left: number };
  transformOrigin: Corner;
  /** How tall the panel may be there, as CSS; absent when nothing but the window caps it. */
  maxHeight?: string;
}

const TOP_LEFT: Corner = { vertical: 'top', horizontal: 'left' };

/** The anchor's box; no element to measure is the page's body. */
function boxOf({ anchorEl, anchorReference, anchorPosition }: PointAnchoring): AnchorRect {
  if (anchorReference === 'anchorPosition' && anchorPosition !== undefined) {
    return { x: anchorPosition.left, y: anchorPosition.top, width: 0, height: 0 };
  }
  const source = typeof anchorEl === 'function' ? anchorEl() : anchorEl;
  const { left, top, width, height } = (source ?? document.body).getBoundingClientRect();
  return { x: left, y: top, width, height };
}

const isCorner = (origin: Corner): origin is AnchorOrigin => origin.vertical === 'top' || origin.vertical === 'bottom';

const SHARES: Record<string, number> = { top: 0, left: 0, center: 0.5, bottom: 1, right: 1 };
const along = (size: number, at: number | string): number => (typeof at === 'number' ? at : size * (SHARES[at] ?? 0));

interface Stand {
  anchorOrigin: Corner;
  transformOrigin: Corner;
  offsetY: number;
  maxHeight?: number;
}

/** The side by {@link standBySide}; corners it does not read (a middle, a number) stay as they are written. */
function standOf(anchor: AnchorRect, anchoring: PointAnchoring, { flip, fit, edge, away, trim }: PointRequest): Stand {
  const { anchorOrigin = TOP_LEFT, transformOrigin = TOP_LEFT } = anchoring;
  if (!isCorner(anchorOrigin) || !isCorner(transformOrigin)) return { anchorOrigin, transformOrigin, offsetY: away };
  const window = { width: globalThis.innerWidth, height: globalThis.innerHeight };
  return standBySide({ anchor, window, anchorOrigin, transformOrigin, flip, fit, edgeGap: edge, offsetY: away, border: trim });
}

/** The point the panel is held to now, its corner there, and the room it has. */
export function anchoredPoint(anchoring: PointAnchoring, request: PointRequest): AnchoredPoint {
  const anchor = boxOf(anchoring);
  const stand = standOf(anchor, anchoring, request);
  return {
    position: {
      top: anchor.y + along(anchor.height, stand.anchorOrigin.vertical) + stand.offsetY,
      left: request.anchorX?.() ?? anchor.x + along(anchor.width, stand.anchorOrigin.horizontal),
    },
    transformOrigin: stand.transformOrigin,
    ...(stand.maxHeight === undefined ? {} : { maxHeight: `${stand.maxHeight}px` }),
  };
}

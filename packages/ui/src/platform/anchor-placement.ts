/**
 * WHERE A PANEL SITS BESIDE ITS ANCHOR, IN WINDOW COORDINATES.
 *
 * The arithmetic only, with no renderer in it: `use-anchored-panel.native.ts`
 * measures the two boxes and hands them here. The origins read as MUI's
 * `Popover` reads them: `anchorOrigin` is the point on the anchor,
 * `transformOrigin` the point of the panel that lands on it.
 */
export type VerticalEdge = 'top' | 'bottom';
export type HorizontalEdge = 'left' | 'right';

export interface AnchorOrigin {
  vertical: VerticalEdge;
  horizontal: HorizontalEdge;
}

export interface BoxSize {
  width: number;
  height: number;
}

export interface AnchorRect extends BoxSize {
  x: number;
  y: number;
}

export interface AnchorPlacement {
  anchor: AnchorRect;
  panel: BoxSize;
  window: BoxSize;
  anchorOrigin: AnchorOrigin;
  transformOrigin: AnchorOrigin;
  /** The least distance the panel keeps from every edge of the window. */
  edgeGap: number;
  /** Moves the panel down (or, negative, up) from the anchor point; a flip mirrors it. */
  offsetY?: number | undefined;
  /** The axes on which a panel with no room goes to the anchor's other side. */
  flip?: { vertical?: boolean; horizontal?: boolean } | undefined;
}

/** One edge of the panel, by its distance from the window's left or top. */
export interface Hold {
  at: number;
  /** The held edge is the panel's right or bottom one, which is the one on the anchor. */
  byEnd: boolean;
}

/** One axis of the question: positions along it, `end` being the bottom or the right. */
interface Axis {
  start: number;
  length: number;
  size: number;
  whole: number;
  gap: number;
  anchorAtEnd: boolean;
  panelAtEnd: boolean;
  offset: number;
  flip: boolean;
}

/** The room between the anchor point and the window's edge on the side the panel grows to. */
function roomOf(axis: Axis, anchorAtEnd: boolean, panelAtEnd: boolean, offset: number): number {
  const point = axis.start + (anchorAtEnd ? axis.length : 0) + offset;
  return panelAtEnd ? point - axis.gap : axis.whole - axis.gap - point;
}

function alongAxis(axis: Axis): Hold {
  const { start, length, size, whole, gap, flip } = axis;
  let { anchorAtEnd, panelAtEnd, offset } = axis;
  const room = roomOf(axis, anchorAtEnd, panelAtEnd, offset);
  if (flip && size > room && roomOf(axis, !anchorAtEnd, !panelAtEnd, -offset) > room) {
    anchorAtEnd = !anchorAtEnd;
    panelAtEnd = !panelAtEnd;
    offset = -offset;
  }
  const wanted = start + (anchorAtEnd ? length : 0) + offset - (panelAtEnd ? size : 0);
  // The near edge wins when the panel is longer than the window, so its start is always reachable.
  const at = Math.max(gap, Math.min(wanted, whole - size - gap));
  return { at: panelAtEnd ? at + size : at, byEnd: panelAtEnd };
}

/**
 * The panel's place: at its anchor, flipped where asked, and kept inside the
 * window. Each axis says which edge is held, so a panel that changes size stays
 * at its anchor before it is measured again.
 */
export function placeByAnchor(input: AnchorPlacement): { x: Hold; y: Hold } {
  const { anchor, panel, window, anchorOrigin, transformOrigin, edgeGap, offsetY = 0, flip } = input;
  return {
    x: alongAxis({
      start: anchor.x,
      length: anchor.width,
      size: panel.width,
      whole: window.width,
      gap: edgeGap,
      anchorAtEnd: anchorOrigin.horizontal === 'right',
      panelAtEnd: transformOrigin.horizontal === 'right',
      offset: 0,
      flip: flip?.horizontal === true,
    }),
    y: alongAxis({
      start: anchor.y,
      length: anchor.height,
      size: panel.height,
      whole: window.height,
      gap: edgeGap,
      anchorAtEnd: anchorOrigin.vertical === 'bottom',
      panelAtEnd: transformOrigin.vertical === 'bottom',
      offset: offsetY,
      flip: flip?.vertical === true,
    }),
  };
}

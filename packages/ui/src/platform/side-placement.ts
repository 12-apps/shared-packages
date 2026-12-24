import { placeByAnchor, type AnchorRect, type BoxSize, type Hold } from './anchor-placement';

/**
 * WHERE A PANEL SITS ON ONE SIDE OF ITS ANCHOR, CENTRED ON IT OR IN LINE WITH AN END OF IT.
 *
 * `anchor-placement.ts` lines a panel up with a corner; a card or a bubble with
 * an arrow stands in the middle of a side instead, unless it asks for an end.
 * The arithmetic is the same one: the gap is an anchor made longer at both ends,
 * and the centring is an anchor of no length at the panel's own start.
 */
export type Side = 'top' | 'bottom' | 'left' | 'right';

/** Along the side: centred on the anchor, or with the two starts (left, top) or the two ends in line. */
export type Align = 'start' | 'center' | 'end';

export interface SidePlacement {
  anchor: AnchorRect;
  panel: BoxSize;
  window: BoxSize;
  side: Side;
  /** `center` when left out. */
  align?: Align | undefined;
  /** Between the anchor and the panel. */
  gap: number;
  /** The least distance the panel keeps from every edge of the window. */
  edgeGap: number;
}

export interface SidePlace {
  /** The side it went to: the asked one, or another where it had no room. */
  side: Side;
  x: Hold;
  y: Hold;
  /** The anchor's middle, from the panel's start along the side it stands on. */
  pointsAt: number;
  /** The panel is wholly off the anchor, so an arrow between the two has a meaning. */
  clear: boolean;
}

const OPPOSITE: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

const isRow = (side: Side): boolean => side === 'left' || side === 'right';

/** What is left on a side once the panel, the gap and the window's own edge are taken. */
function spareOn(side: Side, { anchor, panel, window, gap, edgeGap }: SidePlacement): number {
  const taken = gap + edgeGap + (isRow(side) ? panel.width : panel.height);
  switch (side) {
    case 'top':
      return anchor.y - taken;
    case 'left':
      return anchor.x - taken;
    case 'right':
      return window.width - (anchor.x + anchor.width) - taken;
    default:
      return window.height - (anchor.y + anchor.height) - taken;
  }
}

/** The asked side, else the one across, else under or over the anchor, whichever is roomier when none fits. */
function sideWithRoom(input: SidePlacement): Side {
  const spare = (side: Side): number => spareOn(side, input);
  const tried: Side[] = [input.side, OPPOSITE[input.side], 'bottom', 'top'];
  return tried.find((side) => spare(side) >= 0) ?? (spare('top') > spare('bottom') ? 'top' : 'bottom');
}

/** Where the held edge of the panel stands along the side. */
function heldAt(align: Align, start: number, length: number, size: number): number {
  if (align === 'start') return start;
  return align === 'end' ? start + length : start + length / 2 - size / 2;
}

export function placeOnSide(input: SidePlacement): SidePlace {
  const { anchor, panel, window, align = 'center', gap, edgeGap } = input;
  const side = sideWithRoom(input);
  const row = isRow(side);
  const middle = row ? anchor.y + anchor.height / 2 : anchor.x + anchor.width / 2;
  const held = row
    ? heldAt(align, anchor.y, anchor.height, panel.height)
    : heldAt(align, anchor.x, anchor.width, panel.width);
  const byEnd = align === 'end';
  const { x, y } = placeByAnchor({
    anchor: row
      ? { x: anchor.x - gap, width: anchor.width + 2 * gap, y: held, height: 0 }
      : { x: held, width: 0, y: anchor.y - gap, height: anchor.height + 2 * gap },
    panel,
    window,
    anchorOrigin: { vertical: side === 'bottom' ? 'bottom' : 'top', horizontal: side === 'right' ? 'right' : 'left' },
    transformOrigin: {
      vertical: side === 'top' || (row && byEnd) ? 'bottom' : 'top',
      horizontal: side === 'left' || (!row && byEnd) ? 'right' : 'left',
    },
    edgeGap,
  });
  const along = row ? y : x;
  const size = row ? panel.height : panel.width;
  return {
    side,
    x,
    y,
    pointsAt: middle - (along.at - (along.byEnd ? size : 0)),
    clear: spareOn(side, input) >= 0,
  };
}

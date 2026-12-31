import type { CardGridBaseProps } from "./CardGrid.base";

/**
 * THE NUMBERS AND THE ARITHMETIC BOTH `CardGrid` RENDERERS LAY OUT WITH.
 *
 * The web hands them to CSS grid (`rem`, `calc`, `auto-fill`); a device has no
 * grid, so native does the same sums over the width it measured.
 */

/**
 * The grid's own lengths, in design px — every one drawn through the type
 * scale, so the `gap` the grid lays out with and the gap the scroll track math
 * reserves are the same length at any scale.
 */
export const GRID = {
  /** Between cards, unless `gapPx` says otherwise: the grid's `gap`, and what the scroll math reserves per gap. */
  gapPx: 16,
  /**
   * `scroll`: the next card left visible past the last whole one — the
   * "there's more, swipe" hint. Wide enough to read as a clipped card (rounded
   * edge + a slice of its photo) rather than as a rendering glitch.
   */
  peekPx: 28,
  /** Under the row — the tabwoah original's Tailwind `pb-0.5`. */
  paddingBottomPx: 2,
} as const;

/** `scroll`: how many WHOLE cards the rail commits to showing at once, when the caller names no `visibleCards`. */
export const SCROLL_VISIBLE_CARDS = 2;

/** `scroll`: the widest a card gets, when the caller names no `maxCardWidth`. */
export const defaultMaxCardWidth = (cardWidth: number): number => Math.round(cardWidth * 1.6);

/** What the caller says of the `scroll` rail: its whole cards on screen, and the design px between two. */
export type ScrollFit = Pick<CardGridBaseProps, "visibleCards" | "gapPx">;

/**
 * How many cards share the `scroll` rail's width, and the design px of it that
 * are not cards.
 *
 * The container has to cover, in the overflow case: N cards, the N gaps that
 * follow them (one between each pair, one before the peeked card), and the
 * peek. With no overflow there are only N-1 gaps and no peek. A caller that
 * names `visibleCards` gets the overflow case whatever the rail holds.
 */
export function scrollTracks(count: number, { visibleCards, gapPx = GRID.gapPx }: ScrollFit = {}): { tracks: number; reservedPx: number } {
  const named = visibleCards !== undefined;
  const tracks = Math.max(1, Math.floor(named ? visibleCards : Math.min(count, SCROLL_VISIBLE_CARDS)) || 1);
  const overflows = named || count > tracks;
  const gaps = overflows ? tracks : tracks - 1;
  return { tracks, reservedPx: gaps * gapPx + (overflows ? GRID.peekPx : 0) };
}

/** Native's `scroll` card width: the web's `min(max, (100% - reserved) / tracks)`, `scale` being the type scale. */
export function scrollCardWidth(width: number, count: number, maxPx: number, scale: number, fit?: ScrollFit): number {
  const { tracks, reservedPx } = scrollTracks(count, fit);
  return Math.max(0, Math.min(maxPx * scale, (width - reservedPx * scale) / tracks));
}

/** One row of native columns: each card's width, the space between two, and the space before the first. */
export interface CardColumns {
  cardWidth: number;
  columnGap: number;
  inset: number;
}

/** CSS grid's `auto-fill`: as many `cardWidth` columns as fit, and never none. */
const autoFill = (width: number, cardWidth: number, gap: number): number =>
  Math.max(1, Math.floor((width + gap) / (cardWidth + gap)));

/** `fixed`: `repeat(auto-fill, cardWidth)` under `justify-content: space-around`. */
export function fixedColumns(width: number, cardWidth: number, gap: number): CardColumns {
  const columns = autoFill(width, cardWidth, gap);
  const free = Math.max(0, width - columns * cardWidth - (columns - 1) * gap);
  const gutter = free / columns;
  return { cardWidth, columnGap: gap + gutter, inset: gutter / 2 };
}

/**
 * `fluid`: `repeat(auto-fill, minmax(cardWidth, 1fr))`. In a box narrower than
 * one card the column keeps its minimum, as `minmax` does.
 */
export function fluidColumns(width: number, cardWidth: number, gap: number): CardColumns {
  const columns = autoFill(width, cardWidth, gap);
  return { cardWidth: Math.max(cardWidth, (width - (columns - 1) * gap) / columns), columnGap: gap, inset: 0 };
}

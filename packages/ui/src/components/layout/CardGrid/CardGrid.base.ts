import type { ReactNode } from "react";

/**
 * How the grid turns surplus row space into layout:
 *
 * - `"fixed"` — every column is exactly `cardWidth` design px; leftover row space is
 *   spread as even gutters (`justify-content: space-around`). Cards never resize;
 *   the column count changes with the viewport. This is the original tabwoah
 *   card-grid behavior.
 * - `"fluid"` — every column is *at least* `cardWidth` px and stretches (`1fr`)
 *   to fill the row, so cards grow to use the whole width. A lone card stays
 *   left-aligned at a single track's width rather than stretching edge to edge.
 * - `"scroll"` — a single row that scrolls horizontally, with fluid-width cards
 *   sized from the container so that exactly `visibleCards` cards (two unset)
 *   plus a `GRID.peekPx` sliver of the next one fit on screen (up
 *   to `maxCardWidth`, past which more cards simply fit). The sliver is the
 *   point: it makes the rail visibly continue past the fold, so the row reads as
 *   swipeable instead of as a finished pair of cards. Wrapping is off; the row
 *   overflows on the x and scroll-snaps to each card's start so a swipe lands on
 *   a clean card boundary.
 */
export type CardGridVariant = "fixed" | "fluid" | "scroll";

/** What a `CardGrid` takes on both renderers: no DOM, no MUI, no react-native. */
export interface CardGridBaseProps {
  /**
   * `"fixed"`: the exact column width. `"fluid"`: the minimum column width
   * (columns grow from here). `"scroll"`: only seeds the default `maxCardWidth`
   * — a scroll track has no minimum, because a minimum is exactly what would
   * break the "two cards plus a peek" promise on a narrow phone.
   *
   * Design px, scaled with the theme's type scale.
   */
  cardWidth: number;
  /**
   * `"scroll"` only: the maximum fluid card width. Defaults to
   * `1.6 × cardWidth`. Design px, scaled with the theme's type scale.
   */
  maxCardWidth?: number;
  /** Layout behavior — see {@link CardGridVariant}. Defaults to `"fixed"`. */
  variant?: CardGridVariant;
  /**
   * `"scroll"` only: how many whole cards show, with the peek of the next one
   * always kept, however few cards the rail holds: rails one above another line
   * up, and a lone card keeps its size. Unset, two show, and a rail with
   * nothing to scroll to divides the row between its cards.
   */
  visibleCards?: number;
  /** The space between cards, in every variant. Design px, scaled with the theme's type scale. Defaults to 16. */
  gapPx?: number;
  /** `"scroll"` only: draws no scrollbar. The row still scrolls: by touch, by wheel and with the arrow keys. */
  hideScrollbar?: boolean;
  /** `data-testid` for the grid container */
  gridTestId?: string;
  children: ReactNode;
}

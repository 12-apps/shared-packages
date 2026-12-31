import { useTheme, type Theme } from "@mui/material/styles/index.js";
import { Children, type CSSProperties, type Ref } from "react";

import { rem } from "../../../tokens/relative";
import { cn } from "../../../utils/cn";

import type { CardGridBaseProps } from "./CardGrid.base";
import { GRID, defaultMaxCardWidth, scrollTracks, type ScrollFit } from "./CardGrid.metrics";

/**
 * The `scroll` track width: the widest a card can be while the container still
 * shows `visibleCards` of them (two unset) plus the peek — or, when there is nothing
 * to scroll to, while the cards still divide the row evenly. Capped at `max` so
 * a desktop-width rail packs in more cards instead of inflating them.
 */
function scrollTrackWidth(theme: Theme, count: number, max: number, fit: ScrollFit): string {
  const { tracks, reservedPx } = scrollTracks(count, fit);
  return `min(${rem(theme, max)}, calc((100% - ${rem(theme, reservedPx)}) / ${tracks}))`;
}

interface CardGridProps extends CardGridBaseProps {
  /** Additional classes appended to the default grid container */
  className?: string;
  /** Ref forwarded to the grid container (used by `useMaxRowsHeight` clipping). */
  containerRef?: Ref<HTMLDivElement>;
}

/**
 * Shared grid container for card layouts. Renders responsive columns via CSS
 * grid, in one of three variants (see `CardGridVariant`).
 *
 * Ported from the tabwoah card grid (the `"fixed"` variant is verbatim). The one
 * adaptation: that app is Tailwind (`className="grid gap-4 pb-0.5"`); this one
 * has no Tailwind, so those three utilities (display:grid, gap 16 design px,
 * padding-bottom 2 design px) live in `style`, drawn through `rem`.
 */
export function CardGrid({
  cardWidth,
  maxCardWidth,
  variant = "fixed",
  visibleCards,
  gapPx = GRID.gapPx,
  hideScrollbar = false,
  className,
  gridTestId,
  containerRef,
  children,
}: CardGridProps) {
  const theme = useTheme();
  const style: CSSProperties = {
    display: "grid",
    gap: rem(theme, gapPx),
    paddingBottom: rem(theme, GRID.paddingBottomPx),
  };

  if (variant === "scroll") {
    const max = maxCardWidth ?? defaultMaxCardWidth(cardWidth);
    // One row, laid out as implicit columns, that scrolls sideways. Each column
    // is derived from the container so the whole cards plus a peek of the next
    // always fit (see `scrollTrackWidth`). Scroll-snap makes a swipe settle on a
    // card boundary instead of drifting mid-card.
    style.gridAutoFlow = "column";
    style.gridAutoColumns = scrollTrackWidth(theme, Children.count(children), max, { visibleCards, gapPx });
    style.overflowX = "auto";
    style.overflowY = "hidden";
    style.scrollSnapType = "x mandatory";
    if (hideScrollbar) style.scrollbarWidth = "none";
  } else if (variant === "fluid") {
    style.gridTemplateColumns = `repeat(auto-fill, minmax(${rem(theme, cardWidth)}, 1fr))`;
  } else {
    style.gridTemplateColumns = `repeat(auto-fill, ${rem(theme, cardWidth)})`;
    // `space-around` only distributes leftover width in the fixed variant; the
    // fluid variant consumes it via `1fr` and scroll overflows instead.
    style.justifyContent = "space-around";
  }

  // In the scroll variant each card is a snap target, so a swipe aligns to its
  // start. The snap-align sits on a wrapper (the grid item) so callers' children
  // stay untouched; the other variants render children directly.
  const content =
    variant === "scroll"
      ? Children.map(children, (child) => (
          <div style={{ scrollSnapAlign: "start" }}>{child}</div>
        ))
      : children;

  return (
    <div ref={containerRef} className={cn(className)} style={style} data-testid={gridTestId}>
      {content}
    </div>
  );
}

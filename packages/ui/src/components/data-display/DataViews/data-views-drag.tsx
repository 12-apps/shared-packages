"use client";

import type { Theme } from "@mui/material/styles/index.js";

import { Box } from "../../../mui/Box";
import { rem, sxRem } from "../../../tokens/relative";

import type { DragItemProps } from "./data-views-drag.core";
import { DRAG_METRICS } from "./data-views-drag.metrics";

export {
  DragContainerProvider,
  useDragItem,
  type DragContainerValue,
  type DragItemProps,
} from "./data-views-drag.core";

/**
 * THE DROP MARKER — one rule across the card's edge, drawn where the item lands.
 *
 * Shared by every draggable surface rather than reimplemented per card, so a
 * reorderable list, a board column and a grid of tiles all say the same thing
 * the same way. A consumer wiring its own DnD gets this for free by publishing
 * `dropIndicator`; it never draws the marker itself.
 *
 * ABSOLUTE, AND OUTSIDE THE FLOW ON PURPOSE. A marker that took layout space
 * would push every row below it down by its own height the moment it appeared —
 * the list would twitch as you dragged across it, and the gap you were aiming
 * at would move out from under the pointer. Drawn over the gap instead, nothing
 * reflows.
 *
 * `pointerEvents: none` so it cannot swallow the dragover events that placed it,
 * and `aria-hidden` because the position it reports belongs in a live region the
 * LIST owns — fifty rows each announcing a marker is a screen-reader nightmare.
 */
export function DropIndicator({ edge }: { edge: "before" | "after" }): React.JSX.Element {
  return (
    <Box
      aria-hidden
      data-slot="drop-indicator"
      data-drop-edge={edge}
      sx={{
        position: "absolute",
        left: 0,
        right: 0,
        // Centred ON the gap rather than inside the card: the item lands
        // BETWEEN two rows, and a rule sitting within one of them reads as
        // "into this row" instead.
        ...(edge === "before" ? { top: sxRem(-DRAG_METRICS.markerOffset) } : { bottom: sxRem(-DRAG_METRICS.markerOffset) }),
        height: sxRem(DRAG_METRICS.markerThickness),
        borderRadius: 2,
        bgcolor: "primary.main",
        pointerEvents: "none",
        zIndex: DRAG_METRICS.markerLayer,
      }}
    />
  );
}

/**
 * The grip. Six dots, the convention everywhere, drawn rather than imported so
 * this costs no icon dependency.
 *
 * `cursor: grab` on the handle only when the container gates drags to it —
 * otherwise the whole card carries the cursor and the handle is just an
 * affordance saying so.
 */
export function DragHandle({
  handleProps,
  gated,
  testId,
}: {
  handleProps: DragItemProps | undefined;
  gated: boolean;
  testId?: string;
}): React.JSX.Element {
  return (
    <Box
      component="span"
      aria-hidden={handleProps ? undefined : true}
      data-testid={testId}
      {...handleProps}
      sx={{
        display: "inline-grid",
        gridTemplateColumns: (theme: Theme) => `repeat(2, ${rem(theme, DRAG_METRICS.dot)})`,
        gap: sxRem(DRAG_METRICS.dotGap),
        flexShrink: 0,
        p: 0.5,
        borderRadius: 1,
        color: "text.disabled",
        cursor: gated ? "grab" : "inherit",
        touchAction: "none",
        "&:active": { cursor: gated ? "grabbing" : "inherit" },
        "&:hover": { color: "text.secondary" },
      }}
    >
      {Array.from({ length: 6 }).map((_, index) => (
        <Box
          key={index}
          component="span"
          sx={{ width: sxRem(DRAG_METRICS.dot), height: sxRem(DRAG_METRICS.dot), borderRadius: "50%", bgcolor: "currentColor" }}
        />
      ))}
    </Box>
  );
}

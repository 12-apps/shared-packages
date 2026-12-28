import type { Theme } from "@mui/material/styles/index.js";

import { rem } from "../../../tokens/relative";

/**
 * The card grid's `grid-template-columns`, as an sx fragment.
 *
 * One rule at every width: each card asks for `targetWidth` and `auto-fill`
 * decides how many fit. Density moves the target, so it changes the count at
 * every size — which the previous column-count cap could not do, because its
 * track floor bottomed out at a constant shared by all three densities.
 *
 * Below `sm` this is a single column, and no target changes that. That is why
 * the density control hides itself there rather than offering three settings
 * that all draw the same thing. Its minimum is 0, not the content's: a bare
 * `1fr` grew to the longest unbroken title, so the title never reached its own
 * ellipsis and the column ran past the screen.
 */
export function cardGridTracks(targetWidth: number) {
  return {
    gridTemplateColumns: (theme: Theme) => ({
      xs: "minmax(0, 1fr)",
      sm: `repeat(auto-fill, minmax(${rem(theme, targetWidth)}, 1fr))`,
    }),
  };
}

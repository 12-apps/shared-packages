"use client";

import { useTheme } from "@mui/material/styles/index.js";
import { useMemo } from "react";

import type { DataViewsColumnBuilders } from "./data-views-columns.core";
import { buildGridColumns, buildRowActionsColumn } from "./data-views-grid-helpers";

export type { HideableColumn } from "./data-views-columns.core";

/**
 * The web grid's column builders: the MUI kebab column, drawn at the theme's
 * type scale, and the clickable-cell grid columns. Memoised on the theme, so
 * the derived columns rebuild exactly when the theme changes, as before the
 * derivations moved to `data-views-columns.core.ts`.
 */
export function useWebColumnBuilders(): DataViewsColumnBuilders {
  const theme = useTheme();
  return useMemo(
    () => ({
      actionsColumn: (build) => buildRowActionsColumn({ ...build, theme }),
      gridColumns: buildGridColumns,
    }),
    [theme],
  );
}

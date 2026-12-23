"use client";

import { createContext, useContext, type ReactNode } from "react";

import { Box } from "../../../mui/Box";
import { sxRem } from "../../../tokens/relative";
import type { ListCardCellConfig } from "./list-card-cells.core";

export {
  DEFAULT_CELL_WIDTH,
  cellTracks,
  compactCellTracks,
  type ListCardCellConfig,
} from "./list-card-cells.core";

const ALIGN_ITEMS = { start: "flex-start", center: "center", end: "flex-end" } as const;
const TEXT_ALIGN = { start: "left", center: "center", end: "right" } as const;

/**
 * The config handed down by the list.
 *
 * A card inside a group takes its columns from here rather than from props, so
 * there is exactly one declaration of the list's shape and no way for a row to
 * hold a different one.
 */
const CellConfigContext = createContext<readonly ListCardCellConfig<never>[] | null>(null);

export function CellConfigProvider({
  cells,
  children,
}: {
  cells: readonly ListCardCellConfig<never>[] | undefined;
  children: ReactNode;
}): React.JSX.Element {
  return <CellConfigContext.Provider value={cells ?? null}>{children}</CellConfigContext.Provider>;
}

/** The list's cell config, if it declared one. */
export function useCellConfig(): readonly ListCardCellConfig<never>[] | null {
  return useContext(CellConfigContext);
}

/**
 * One cell rendered from its config.
 *
 * Both lines truncate rather than wrap: a row is a fixed-height scanning unit,
 * and a cell that grows to two lines because one name was long drags every rail
 * on that row down with it. Whatever does not fit belongs in the expandable
 * body, which is the entire reason the body exists.
 */
function Cell<T extends Record<string, unknown>>({
  config,
  row,
}: {
  config: ListCardCellConfig<T>;
  row: T;
}): React.JSX.Element {
  const align = config.align ?? "start";
  const numeric = align === "end" ? { fontVariantNumeric: "tabular-nums" } : {};
  const clamp = {
    minWidth: 0,
    maxWidth: "100%",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  } as const;
  const secondary = config.secondary?.(row);
  return (
    <Box
      data-slot={`cell-${config.id}`}
      sx={{
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: ALIGN_ITEMS[align],
        justifyContent: "center",
        textAlign: TEXT_ALIGN[align],
      }}
    >
      <Box
        component="span"
        sx={{ ...clamp, fontSize: sxRem(14), fontWeight: config.strong ? 700 : 600, lineHeight: 1.25, ...numeric }}
      >
        {config.primary(row)}
      </Box>
      {secondary != null && (
        <Box
          component="span"
          sx={{ ...clamp, fontSize: sxRem(12.5), lineHeight: 1.3, color: "text.secondary", ...numeric }}
        >
          {secondary}
        </Box>
      )}
    </Box>
  );
}

/** Every configured cell of a row, in the list's declared order. */
export function ListCardCells<T extends Record<string, unknown>>({
  cells,
  row,
}: {
  cells: readonly ListCardCellConfig<T>[];
  row: T;
}): React.JSX.Element {
  return (
    <>
      {cells.map((config) => (
        <Cell key={config.id} config={config} row={row} />
      ))}
    </>
  );
}

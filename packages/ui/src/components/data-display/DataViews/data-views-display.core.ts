/**
 * The "Exibir" panel's decisions, renderer-neutral: which tabs it has, how a
 * sort direction is worded, which layouts and densities it offers, and how a
 * column moves. The web and the native panel draw these; neither re-derives
 * them (ADR 0497).
 */
import type { DataViewsCopy } from "./data-views-copy";
import type { DataViewsDensity } from "./data-views-layout.core";
import type { DataViewsLayout } from "./data-views-types";

/** Which tab is showing. `columns` first: it is what an operator opens this for. */
export type DisplayTabKey = "sort" | "columns" | "display";

export function displayTabs(
  copy: DataViewsCopy,
): { key: DisplayTabKey; label: string }[] {
  return [
    { key: "sort", label: copy.display.sortTab },
    { key: "columns", label: copy.display.columnsTab },
    { key: "display", label: copy.display.panelTab },
  ];
}

/**
 * Direction labels read in the COLUMN'S OWN TERMS. "Crescente" on a currency
 * column is a puzzle the operator has to solve every time; "Menor → maior" is
 * not, and "Mais recente" is what someone actually means about a date.
 */
const DIRECTION_LABELS: Record<string, [string, string]> = {
  number: ["Menor → maior", "Maior → menor"],
  currency: ["Menor → maior", "Maior → menor"],
  date: ["Mais antigo", "Mais recente"],
  text: ["A → Z", "Z → A"],
};

/** The direction wording for a sort field, falling back to alphabetical. */
export function directionLabels(kind: string | undefined): [string, string] {
  return DIRECTION_LABELS[kind ?? "text"] ?? DIRECTION_LABELS.text!;
}

export const LAYOUT_TILE_LABELS: Record<DataViewsLayout, string> = {
  table: "Tabela",
  list: "Lista",
  cards: "Grade",
  board: "Quadro",
};

/** The layouts a table can render: always the table, then each one it was given what to draw with. */
export function availableLayouts(flags: {
  canUseList: boolean;
  canUseCards: boolean;
  canUseBoard: boolean;
}): DataViewsLayout[] {
  return [
    "table",
    ...(flags.canUseList ? (["list"] as const) : []),
    ...(flags.canUseCards ? (["cards"] as const) : []),
    ...(flags.canUseBoard ? (["board"] as const) : []),
  ];
}

/** One density tile: its value, its label, and its preview (a row gap in design px, or a count across). */
export interface DensityTile {
  value: DataViewsDensity;
  label: string;
  gap: number;
  columns: number;
}

/**
 * The density tiles, phrased for whichever layout is on screen. A layout the
 * pack does not key falls back to the table's words rather than rendering
 * three blank tiles.
 */
export function densityTiles(
  layout: DataViewsLayout,
  copy: DataViewsCopy,
): DensityTile[] {
  const labels =
    copy.display.densityLabels[layout] ?? copy.display.densityLabels.table;
  return [
    {
      value: "compact",
      label: labels?.compact ?? "compact",
      gap: 2,
      columns: 4,
    },
    { value: "cozy", label: labels?.cozy ?? "cozy", gap: 5, columns: 3 },
    {
      value: "comfortable",
      label: labels?.comfortable ?? "comfortable",
      gap: 8,
      columns: 2,
    },
  ];
}

/** Swap the column at `id` with its neighbour `delta` places away; out of range, the order as it was. */
export function moved(order: string[], id: string, delta: number): string[] {
  const from = order.indexOf(id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= order.length) return order;
  const next = [...order];
  [next[from], next[to]] = [next[to]!, next[from]!];
  return next;
}

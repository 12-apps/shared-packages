/**
 * EXPORT's contract, renderer-neutral: what a host is asked to produce, and
 * the request built from the live query. The web and the native Exportar
 * control both hand the host this one request (ADR 0497).
 */
import type { DataViewQuery } from "./data-views-types";

/** What a host can be asked to produce. */
export type DataViewExportFormat = "xlsx" | "csv" | "json";

/** The request handed to the host when the operator picks a format. */
export interface DataViewExportRequest {
  format: DataViewExportFormat;
  /**
   * The live query with `page: 1` and `pageSize` set to the whole matched
   * total — i.e. "everything this filter selects", not this page.
   */
  query: DataViewQuery;
  /**
   * The selected row ids, when the operator has a selection. The host filters
   * the re-queried rows to these; absent means the whole filtered set.
   */
  selectedIds?: Array<string | number>;
  /** The visible columns, in the operator's current order. */
  columns: { id: string; label: string }[];
}

/** Injected export. Absent ⇒ no Exportar control, exactly like `renderCard`. */
export interface DataViewExport {
  /** Runs the export. Awaited, so the trigger can show it is working. */
  onExport: (request: DataViewExportRequest) => Promise<void> | void;
  /** Formats to offer, in menu order. Defaults to all three. */
  formats?: DataViewExportFormat[];
}

export const ALL_FORMATS: DataViewExportFormat[] = ["xlsx", "csv", "json"];

/** The request for `format`: the query unpaginated, the selection when there is one, the visible columns. */
export function exportRequest(
  format: DataViewExportFormat,
  query: DataViewQuery,
  totalCount: number,
  selectedIds: Array<string | number>,
  columns: { id: string; label: string }[],
): DataViewExportRequest {
  return {
    format,
    query: { ...query, page: 1, pageSize: Math.max(1, totalCount) },
    selectedIds: selectedIds.length > 0 ? [...selectedIds] : undefined,
    columns,
  };
}

/**
 * A column as Exportar reads it: a text `header` is its label, and `hideable:
 * false` keeps it always shown. The controller's grid columns are the DataView
 * columns spread, so they carry both.
 */
export interface ExportColumnSource {
  id: string;
  header?: unknown;
  hideable?: boolean;
}

/**
 * The columns the export names, in the operator's current order: every column
 * shown on screen that carries a text header. A column that cannot be hidden is
 * always shown; any other one only when `visibleColumns` lists it.
 */
export function exportColumns(
  columnOrder: string[],
  visibleColumns: string[],
  labels: ExportColumnSource[],
): { id: string; label: string }[] {
  const byId = new Map(labels.map((col) => [col.id, col]));
  return columnOrder.flatMap((id) => {
    const col = byId.get(id);
    if (!col || typeof col.header !== "string" || col.header === "") return [];
    if (col.hideable !== false && !visibleColumns.includes(id)) return [];
    return [{ id, label: col.header }];
  });
}

/**
 * Runs the host's export with the busy flag held until it settles, rejected
 * included: a failed export must not leave the trigger spinning. A rejection
 * is passed on untouched: the menu shows its error line and rethrows, so the
 * host's unhandled-rejection handler still sees the host's own error.
 */
export async function runExport(
  onExport: DataViewExport["onExport"],
  request: DataViewExportRequest,
  setBusy: (busy: boolean) => void,
): Promise<void> {
  setBusy(true);
  try {
    await onExport(request);
  } finally {
    setBusy(false);
  }
}

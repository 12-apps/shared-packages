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
 * Runs the host's export with the busy flag held until it settles, rejected
 * included: a failed export must not leave the trigger spinning. It never
 * rejects: it resolves `false` when the host's export failed, so the menu can
 * show its error line and a tap's handler leaves no rejection unhandled.
 */
export async function runExport(
  onExport: DataViewExport["onExport"],
  request: DataViewExportRequest,
  setBusy: (busy: boolean) => void,
): Promise<boolean> {
  setBusy(true);
  try {
    await onExport(request);
    return true;
  } catch {
    return false;
  } finally {
    setBusy(false);
  }
}

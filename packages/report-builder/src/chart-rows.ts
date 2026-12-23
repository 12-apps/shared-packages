import type { RenderLabelCopy } from './copy';
import { rankBySize, splitTail } from './fold';
import { isSuppressed, type CompiledQuery, type EntityDef, type ReportCellValue, type ReportRow } from './types';

/**
 * A chart's data points, with every SUPPRESSED cell turned into a gap
 * (FUT-454). A chart series is numeric: handing it the marker string would
 * plot garbage or NaN. `null` is what the renderer already draws for a missing
 * point, and "hidden" is supposed to be indistinguishable from "absent"
 * anyway — the same rule the cell formatter follows.
 */
export function withoutSuppressedCells(rows: ReportRow[]): ReportRow[] {
  if (!rows.some((row) => Object.values(row).some(isSuppressed))) return rows;
  return rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([key, value]) => [key, isSuppressed(value) ? null : value]),
    ),
  );
}

/**
 * The axis values as the catalog names them. A chart prints its axis, slice and
 * tooltip straight from the row, with no column to look a label up in, so a
 * coded value would reach the reader as its code. A value outside the closed
 * set keeps showing as it is.
 */
function withLabels(rows: ReportRow[], query: CompiledQuery, entity: EntityDef): ReportRow[] {
  const axis = query.dimensions[0];
  const values = axis && entity.fields[axis.field]?.values;
  if (!axis || !values || values.length === 0) return rows;
  const labels = new Map<ReportCellValue, string>(values.map((option) => [option.value, option.label]));
  return rows.map((row) => {
    const raw = row[axis.alias] ?? null;
    return { ...row, [axis.alias]: labels.get(raw) ?? raw };
  });
}

/**
 * The slices of a one-measure pie: at most one per colour, the smallest folded
 * into a last one that says how many it holds. The count is what tells it from
 * a value the host itself calls "Outros".
 *
 * A row with nothing to draw (zero, or a gap) is no slice, but the renderer
 * still spends a colour on it, so past the palette's length it is left out.
 */
function foldSlices(rows: ReportRow[], query: CompiledQuery, maxSlices: number, copy: RenderLabelCopy): ReportRow[] {
  const axis = query.dimensions[0];
  const measure = query.measures[0];
  if (!axis || !measure || query.measures.length > 1 || rows.length <= maxSlices) return rows;
  const slices = rows
    .map((row) => ({ row, label: String(row[axis.alias] ?? ''), total: Number(row[measure.alias] ?? 0) }))
    .filter((slice) => slice.total !== 0);
  const { tail } = splitTail(rankBySize(slices), maxSlices, measure.aggregation);
  if (tail.length === 0) return slices.map((slice) => slice.row);
  const folded = new Set(tail);
  const name = copy.foldedSlices?.(tail.length) ?? `${copy.othersBucket} (${tail.length})`;
  return [
    ...slices.filter((slice) => !folded.has(slice)).map((slice) => slice.row),
    { [axis.alias]: name, [measure.alias]: tail.reduce((sum, slice) => sum + slice.total, 0) },
  ];
}

/**
 * The rows a chart is DRAWN from, when they are not the rows its table reads:
 * labels in place of codes, and a pie folded to `maxSlices`. Empty when the two
 * are the same, so a payload carries the second set only where it says more.
 */
export function chartRowsFor(
  rows: ReportRow[],
  query: CompiledQuery,
  entity: EntityDef,
  copy: RenderLabelCopy,
  maxSlices = Infinity,
): { chartRows?: ReportRow[] } {
  const chartRows = foldSlices(withLabels(rows, query, entity), query, maxSlices, copy);
  return chartRows === rows ? {} : { chartRows };
}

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

/** The rows a pie is drawn from, and where among them the folded slice is. */
interface Slices {
  rows: ReportRow[];
  foldedRow?: number;
}

/**
 * Whether the last row is the remainder the ENGINE folded past the author's
 * top-N (`foldOthers` in `memory.ts`). It is the one way a query returns more
 * rows than its top-N, so the count says it. The row's name cannot: a host may
 * have a value called "Outros".
 */
function endsInRemainder(rows: ReportRow[], query: CompiledQuery): boolean {
  return query.topN !== undefined && query.dimensions.length === 1 && rows.length > query.topN;
}

/**
 * The slices of a one-measure pie: at most one per colour, the smallest folded
 * into one that says how many it holds. The count is what tells it from a value
 * the host itself calls "Outros".
 *
 * The query's own remainder joins that slice whatever its size, so a pie never
 * shows two leftovers. How many values it holds is not known here, and then the
 * slice carries no number.
 *
 * A row with nothing to draw (zero, or a gap) is no slice, but the renderer
 * still spends a colour on it, so past the palette's length it is left out. A
 * NEGATIVE value is no slice either: added to the fold it would hide as much
 * of the values it sits beside. It keeps its own row, after every slice, where
 * it takes no slice's colour.
 */
function foldSlices(rows: ReportRow[], query: CompiledQuery, maxSlices: number, copy: RenderLabelCopy): Slices {
  const axis = query.dimensions[0];
  const measure = query.measures[0];
  if (!axis || !measure || query.measures.length > 1 || rows.length <= maxSlices) return { rows };
  const remainder = endsInRemainder(rows, query) ? rows.at(-1) : undefined;
  const parts = rows.map((row) => ({ row, label: String(row[axis.alias] ?? ''), total: Number(row[measure.alias] ?? 0) }));
  const slices = parts.filter((part) => part.total > 0);
  const negatives = parts.filter((part) => part.total < 0).map((part) => part.row);
  // Ranked last, the remainder is always in the tail when there is one.
  const ranked = rankBySize(slices.filter((slice) => slice.row !== remainder));
  const { tail } = splitTail([...ranked, ...slices.filter((slice) => slice.row === remainder)], maxSlices, measure.aggregation);
  if (tail.length === 0) return { rows: [...slices.map((slice) => slice.row), ...negatives] };
  const folded = new Set(tail);
  const kept = slices.filter((slice) => !folded.has(slice)).map((slice) => slice.row);
  const name = tail.some((slice) => slice.row === remainder)
    ? copy.othersBucket
    : (copy.foldedSlices?.(tail.length) ?? `${copy.othersBucket} (${tail.length})`);
  const fold = { [axis.alias]: name, [measure.alias]: tail.reduce((sum, slice) => sum + slice.total, 0) };
  return { rows: [...kept, fold, ...negatives], foldedRow: kept.length };
}

/**
 * The rows a chart is DRAWN from, when they are not the rows its table reads:
 * labels in place of codes, and a pie folded to `maxSlices`. Empty when the two
 * are the same, so a payload carries the second set only where it says more.
 *
 * `foldedRow` points at the slice the fold made. Its name is a word, not a
 * value of the axis, so no reader may format it as one.
 */
export function chartRowsFor(
  rows: ReportRow[],
  query: CompiledQuery,
  entity: EntityDef,
  copy: RenderLabelCopy,
  maxSlices = Infinity,
): { chartRows?: ReportRow[]; foldedRow?: number } {
  const slices = foldSlices(withLabels(rows, query, entity), query, maxSlices, copy);
  if (slices.rows === rows) return {};
  return { chartRows: slices.rows, ...(slices.foldedRow === undefined ? {} : { foldedRow: slices.foldedRow }) };
}

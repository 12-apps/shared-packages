import type { ChartDataPoint, ChartProps } from './Chart.types';

/**
 * The category axis' rules with no renderer in them: which categories are
 * labelled, and how long a label may be. Why they exist is told in
 * `./chart-axis`, the web's entry to them.
 */

/** Category ticks kept before thinning starts. */
const DEFAULT_MAX_CATEGORY_TICKS = 8;
/** Category tick labels longer than this are truncated with an ellipsis. */
const DEFAULT_TICK_LABEL_MAX_CHARS = 12;

/**
 * Thin a category axis to at most `maxTicks` labels, keeping every nth.
 *
 * The walk runs from the END so the last category is always labelled — the
 * most recent day/bucket is the one a reader looks for first. Returns
 * `undefined` when everything already fits, which leaves Recharts' own
 * width-aware thinning in charge of the common small-data case.
 *
 * Also `undefined` when a value repeats: Recharts places an explicit tick by
 * looking its value up in the scale, so a duplicate would land the label on
 * the first row that carries it rather than on the row it was picked for.
 */
export function selectCategoryTicks(
  values: ReadonlyArray<string | number>,
  maxTicks: number,
): Array<string | number> | undefined {
  if (maxTicks < 1 || values.length <= maxTicks) return undefined;
  if (new Set(values).size !== values.length) return undefined;
  const step = Math.ceil(values.length / maxTicks);
  const kept: Array<string | number> = [];
  for (let index = values.length - 1; index >= 0; index -= step) {
    const value = values[index];
    if (value !== undefined) kept.push(value);
  }
  return kept.reverse();
}

/** The category-axis values of `data`, in row order, skipping empty cells. */
export function categoryValues(
  data: ReadonlyArray<ChartDataPoint>,
  xAxisKey: string,
): Array<string | number> {
  const values: Array<string | number> = [];
  for (const row of data) {
    const value = row[xAxisKey];
    if (value !== null && value !== undefined) values.push(value);
  }
  return values;
}

/** Shorten a tick label to `maxChars`, ellipsis included, never mid-render. */
export function truncateTickLabel(value: unknown, maxChars: number): string {
  const text = value === null || value === undefined ? '' : String(value);
  if (maxChars < 1 || text.length <= maxChars) return text;
  return `${text.slice(0, maxChars - 1)}…`;
}

/** Resolved geometry for the shared cartesian axes. */
export interface CartesianAxisConfig {
  /** Gap between an axis line and its tick labels, px. */
  tickMargin: number;
  /** Explicit category ticks once thinning applies; `undefined` = Recharts decides. */
  categoryTicks: Array<string | number> | undefined;
  /** Category tick label formatter (truncation). */
  tickFormatter: (value: unknown) => string;
}

export function resolveAxisConfig(
  props: Pick<ChartProps, 'data' | 'xAxisKey' | 'maxCategoryTicks' | 'tickLabelMaxChars'>,
  tickMargin: number,
): CartesianAxisConfig {
  const maxChars = props.tickLabelMaxChars ?? DEFAULT_TICK_LABEL_MAX_CHARS;
  return {
    tickMargin,
    categoryTicks: selectCategoryTicks(
      categoryValues(props.data, props.xAxisKey ?? 'name'),
      props.maxCategoryTicks ?? DEFAULT_MAX_CATEGORY_TICKS,
    ),
    tickFormatter: (value: unknown) => truncateTickLabel(value, maxChars),
  };
}

/** Bars in design px: the corner radius and the thickness cap, unless the caller says otherwise. */
export const barDesignPx = (props: Pick<ChartProps, 'barRadius' | 'maxBarWidth' | 'stacked'>): { radius: number; maxSize: number } => ({
  // A stacked segment rounded on its top corners tears a notch out of the
  // segment above it, so stacks stay square.
  radius: props.stacked ? 0 : (props.barRadius ?? 3),
  maxSize: props.maxBarWidth ?? 38,
});

import type { ChartDataPoint, ChartProps, ChartSeries } from './Chart.types';
import { numberOf } from './chart-cartesian';

/** One row in words: where it is, and each value on it with its name. */
export interface RowWords {
  /** The row's category; empty when it has none, or when it names the value itself. */
  place: string;
  values: Array<{ name: string; value: string; /** The series' position, or a slice's row. */ index: number }>;
}

export interface RowWordsInput {
  series: readonly ChartSeries[];
  xAxisKey: string;
  formatValue: (value: number) => string;
}

export const seriesName = (series: ChartSeries): string => series.name ?? series.dataKey;

/** A category as text. */
export const placeOf = (row: ChartDataPoint, xAxisKey: string): string => {
  const category = row[xAxisKey];
  return category === null || category === undefined ? '' : String(category);
};

/** A row of a chart with series; `null` when it has no value to say. */
export function rowWords(row: ChartDataPoint, { series, xAxisKey, formatValue }: RowWordsInput): RowWords | null {
  const values = series.flatMap((one, index) => {
    const value = numberOf(row[one.dataKey]);
    return value === null ? [] : [{ name: seriesName(one), value: formatValue(value), index }];
  });
  return values.length === 0 ? null : { place: placeOf(row, xAxisKey), values };
}

/** A row of a pie, which is one slice: its category is the value's own name. */
export function sliceWords(row: ChartDataPoint, index: number, { series, xAxisKey, formatValue }: RowWordsInput): RowWords | null {
  const value = numberOf(row[series[0]?.dataKey ?? 'value']);
  return value === null ? null : { place: '', values: [{ name: placeOf(row, xAxisKey), value: formatValue(value), index }] };
}

/** The parts of a pie's centre that have words, as text: a missing or an empty half is left out, and 0 is a value. Untyped data may hold a null, which is no centre. */
export function centreTexts(centre: ChartProps['centerLabel']): Array<{ part: 'title' | 'label' | 'value'; words: string }> {
  const parts = typeof centre === 'object' && centre ? ([['label', centre.label], ['value', centre.value]] as const) : ([['title', centre]] as const);
  return parts.map(([part, words]) => ({ part, words: String(words ?? '') })).filter(({ words }) => words !== '');
}

/** A pie's centre, as text. */
export const centreWords = (centre: ChartProps['centerLabel']): string => centreTexts(centre).map(({ words }) => words).join(' ');

const rowReading = ({ place, values }: RowWords): string =>
  (place ? `${place}: ` : '') + values.map(({ name, value }) => `${name} ${value}`.trim()).join(', ');

/**
 * THE CHART, SAID: each row's category and every value on it, in the caller's
 * own words and format. This file adds punctuation and no word. Empty when
 * there is no value to say.
 */
export function chartReading(heads: ReadonlyArray<string | undefined>, rows: ReadonlyArray<RowWords | null>): string {
  const said = rows.flatMap((row) => (row ? [rowReading(row)] : []));
  if (said.length === 0) return '';
  const head = heads.filter((name) => Boolean(name)).join(', ');
  return [...(head ? [head] : []), ...said].join('; ');
}

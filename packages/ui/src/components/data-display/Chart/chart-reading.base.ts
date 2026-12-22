import type { ChartDataPoint, ChartSeries } from './Chart.types';
import { numberOf } from './chart-cartesian';

export interface ChartReadingInput {
  data: readonly ChartDataPoint[];
  series: readonly ChartSeries[];
  xAxisKey: string;
  xAxisLabel?: string;
  yAxisLabel?: string;
  formatValue: (value: number) => string;
}

export const seriesName = (series: ChartSeries): string => series.name ?? series.dataKey;

function rowReading(row: ChartDataPoint, { series, xAxisKey, formatValue }: ChartReadingInput): string[] {
  const values = series.flatMap((one) => {
    const value = numberOf(row[one.dataKey]);
    return value === null ? [] : [`${seriesName(one)} ${formatValue(value)}`];
  });
  if (values.length === 0) return [];
  const category = row[xAxisKey];
  const place = category === null || category === undefined ? '' : `${category}: `;
  return [place + values.join(', ')];
}

/**
 * THE CHART, SAID: each row's category and every value on it, in the caller's
 * own words and format. This file adds punctuation and no word. Empty when
 * there is no value to say.
 */
export function chartReading(input: ChartReadingInput): string {
  const rows = input.data.flatMap((row) => rowReading(row, input));
  if (rows.length === 0) return '';
  const axes = [input.xAxisLabel, input.yAxisLabel].filter((name) => Boolean(name)).join(', ');
  return [...(axes ? [axes] : []), ...rows].join('; ');
}

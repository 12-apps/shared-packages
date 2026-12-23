import type { ChartSpec as WebChartSpec } from './ChartSpec.types';

export type { ChartNumberFormat, ChartSemanticColor, ChartSpecAxis, ChartSpecSeries } from './ChartSpec.types';

/** The spec types the native chart draws: no pie and no donut. */
export type ChartSpecType = 'line' | 'bar' | 'area';

export interface ChartSpec extends Omit<WebChartSpec, 'type' | 'centerLabel'> {
  type: ChartSpecType;
}

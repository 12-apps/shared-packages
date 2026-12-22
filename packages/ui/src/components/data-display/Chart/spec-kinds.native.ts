import type { ChartDataPoint, ChartProps } from './Chart.types.native';
import type { ChartSpec } from './ChartSpec.types';
import { specToChartProps as toProps } from './chart-spec';
import { registerChartSpecRenderer as register, type ChartSpecRenderContext } from './chart-spec-registry';

export { CHART_SEMANTIC_COLORS, ChartSpecError, parseChartSpec, specColorToken } from './chart-spec';
export { getChartSpecRenderer, getRegisteredChartSpecTypes } from './chart-spec-registry';
export type { ChartSpecRenderContext } from './chart-spec-registry';

/** Maps a spec to the native chart's props. */
export type ChartSpecRenderer = (spec: ChartSpec, ctx: ChartSpecRenderContext) => Partial<ChartProps>;

/** The registry is the web's own: only what a renderer may return is narrower here. */
export const registerChartSpecRenderer = register as (type: string, renderer: ChartSpecRenderer) => void;

export const specToChartProps = toProps as (spec: ChartSpec, data: ChartDataPoint[], ctx: ChartSpecRenderContext) => ChartProps;

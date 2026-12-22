import type { ChartDataPoint, ChartProps } from './Chart.types.native';
import type { ChartSpec } from './ChartSpec.types.native';
import { parseChartSpec as parse, specToChartProps as toProps } from './chart-spec';
import {
  getChartSpecRenderer as rendererOf,
  getRegisteredChartSpecTypes as registeredTypes,
  registerChartSpecRenderer as register,
  unregisterChartSpecRenderer,
  type ChartSpecRenderContext,
} from './chart-spec-registry';

export { CHART_SEMANTIC_COLORS, ChartSpecError, specColorToken } from './chart-spec';
export type { ChartSpecRenderContext } from './chart-spec-registry';

// Not drawn here yet: such a spec is refused by name, as any unknown type is, never drawn blank.
unregisterChartSpecRenderer('pie');
unregisterChartSpecRenderer('donut');

// Named here rather than re-exported, so a bundler that drops unused modules still runs the two lines above.
export const getChartSpecRenderer = rendererOf;
export const getRegisteredChartSpecTypes = registeredTypes;

/** Maps a spec to the native chart's props. */
export type ChartSpecRenderer = (spec: ChartSpec, ctx: ChartSpecRenderContext) => Partial<ChartProps>;

/** The registry is the web's own: only what a renderer may return is narrower here. */
export const registerChartSpecRenderer = register as (type: string, renderer: ChartSpecRenderer) => void;

export const parseChartSpec = parse as (input: unknown) => ChartSpec;

export const specToChartProps = toProps as (spec: ChartSpec, data: ChartDataPoint[], ctx: ChartSpecRenderContext) => ChartProps;

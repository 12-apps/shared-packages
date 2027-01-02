import type { Theme } from '@mui/material/styles/index.js';
import type { CSSProperties } from 'react';

import type { ChartInk } from './Chart.ink';
import { chartAnimationMs, chartMargin, resolveSeries } from './Chart.metrics';
import type { ChartDataPoint, ChartProps, ChartSeries } from './Chart.types';
import { resolveAxisConfig, resolveBarGeometry, type BarGeometry, type CartesianAxisConfig } from './chart-axis';
import { axisTextStyle, getSizeStyles, inkOfChart, type SizeStyles } from './chart-internals';
import { remPx } from '../../../tokens/relative';

/**
 * Everything the per-type renderers in `chart-renderers.tsx` read, resolved
 * once from props + theme. Kept out of that file so each renderer is a small
 * JSX function over already-decided values — palette, series, axis geometry,
 * bar geometry — rather than a place where those decisions get made again
 * slightly differently.
 */
export interface ChartRenderContext {
  props: ChartProps;
  theme: Theme;
  sizeStyles: SizeStyles;
  /** The inks of the chart's own parts, held on its card. */
  ink: ChartInk;
  chartColors: string[];
  chartSeries: ChartSeries[];
  strokeType: 'monotone' | 'linear';
  axisStyle: CSSProperties;
  axisConfig: CartesianAxisConfig;
  barGeometry: BarGeometry;
  animationDuration: number;
  commonProps: {
    data: ChartDataPoint[];
    margin: { top?: number; right?: number; bottom?: number; left?: number };
    onClick: (payload: unknown) => void;
  };
}

export function buildChartContext(props: ChartProps, theme: Theme): ChartRenderContext {
  const sizeStyles = getSizeStyles(theme, props.size, props.height);
  const ink = inkOfChart(theme, props);
  const chartColors = props.colors ?? ink.series;
  const handleChartClick = (payload: unknown): void => {
    const chartData = payload as { activePayload?: Array<{ payload: ChartDataPoint }> };
    if (props.onClick && chartData?.activePayload?.[0]) {
      props.onClick(chartData.activePayload[0].payload);
    }
  };
  return {
    props,
    theme,
    sizeStyles,
    ink,
    chartColors,
    chartSeries: resolveSeries(props.data, props.series, props.xAxisKey ?? 'name', chartColors),
    strokeType: (props.curved ?? true) ? 'monotone' : 'linear',
    axisStyle: axisTextStyle(ink, sizeStyles.fontSize),
    axisConfig: resolveAxisConfig(props, sizeStyles.tickMargin),
    barGeometry: resolveBarGeometry(props, theme),
    animationDuration: chartAnimationMs(props),
    commonProps: {
      data: props.data,
      margin: marginPx(theme, chartMargin(props)),
      onClick: handleChartClick,
    },
  };
}

/** The margin is in design px (the prop's contract); Recharts takes px numbers. */
function marginPx(theme: Theme, margin: ReturnType<typeof chartMargin>): ReturnType<typeof chartMargin> {
  return {
    top: remPx(theme, margin.top),
    right: remPx(theme, margin.right),
    bottom: remPx(theme, margin.bottom),
    left: remPx(theme, margin.left),
  };
}

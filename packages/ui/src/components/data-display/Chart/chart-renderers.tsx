import type { Theme } from '@mui/material/styles/index.js';
import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarGrid,
  Radar,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import type { ChartProps, ChartSeries } from './Chart.types';
import { ChartTooltipContent } from './ChartComposables';
import { buildChartContext, type ChartRenderContext } from './chart-context';
import { LegendNames } from './chart-legend';
import { pieCenterLabel } from './chart-pie-centre';
import { sliceValue } from './chart-pie-values';
import { NamedRadar } from './chart-radar-names';
import { remPx } from '../../../tokens/relative';

/**
 * Per-type Recharts renderers for the prop-driven Chart, dispatched from a
 * registry keyed by `ChartProps['type']`. Each renderer reads a prepared
 * {@link ChartRenderContext} so every function stays small.
 */

/** What marks the row under the pointer: a band in a bar chart, which recharts fills, and a line in the others. */
const cursorOf = ({ props, ink }: ChartRenderContext): React.SVGProps<SVGElement> => (props.type === 'bar' ? { fill: ink.band } : { stroke: ink.cursor });

/** An axis' name as recharts writes it, in the axis' own ink. */
const axisName = ({ ink }: ChartRenderContext, value?: string) => (value ? { value, fill: ink.axisName } : undefined);

/** An axis' line and the marks on it. */
const axisLines = ({ ink }: ChartRenderContext) => ({ axisLine: { stroke: ink.axis }, tickLine: { stroke: ink.axis } });

function chartExtras(ctx: ChartRenderContext): React.ReactNode[] {
  const { props } = ctx;
  const nodes: React.ReactNode[] = [];
  if (props.showTooltip !== false) {
    nodes.push(
      <Tooltip key="tooltip" cursor={cursorOf(ctx)} content={<ChartTooltipContent valueFormatter={props.valueFormatter} />} />,
    );
  }
  if (props.showLegend !== false) {
    nodes.push(<Legend key="legend" content={<LegendNames word={ctx.ink.quiet} />} />);
  }
  return nodes;
}

/**
 * Gridlines: solid, and one step below the card border. A dashed line at the
 * border's own weight competes with the data drawn over it.
 */
function chartGrid(ctx: ChartRenderContext): React.ReactElement {
  return <CartesianGrid key="grid" stroke={ctx.ink.grid.stroke} strokeOpacity={ctx.ink.grid.opacity} />;
}

function cartesianAxes(ctx: ChartRenderContext): React.ReactNode[] {
  const { props, axisConfig } = ctx;
  const nodes: React.ReactNode[] = [];
  if (props.showCartesianGrid !== false) nodes.push(chartGrid(ctx));
  nodes.push(
    <XAxis
      key="x"
      dataKey={props.xAxisKey ?? 'name'}
      style={ctx.axisStyle}
      {...axisLines(ctx)}
      label={axisName(ctx, props.xAxisLabel)}
      tickMargin={axisConfig.tickMargin}
      ticks={axisConfig.categoryTicks}
      tickFormatter={axisConfig.tickFormatter}
    />,
    <YAxis
      key="y"
      style={ctx.axisStyle}
      {...axisLines(ctx)}
      label={axisName(ctx, props.yAxisLabel)}
      // Sized from its own widest tick: a fixed 60px lets "R$ 1.234,56" spill
      // out of the card, which is the other way axis text ends up on top of
      // something.
      width="auto"
      tickMargin={axisConfig.tickMargin}
      tickFormatter={props.axisValueFormatter ?? props.valueFormatter}
      allowDecimals={props.allowDecimalTicks !== false}
    />,
  );
  return nodes;
}

/**
 * A series' declared dash (FUT-145), passed only when the series declares one,
 * so an undeclared series renders exactly as before.
 */
function seriesDash(s: ChartSeries): { strokeDasharray?: string } {
  return s.strokeDasharray !== undefined ? { strokeDasharray: s.strokeDasharray } : {};
}

/** The width key {@link seriesWidth} passes through as declared. */
const DECLARED_WIDTH = ['strokeWidth'] as const;

/**
 * A series' declared stroke width, passed only when declared: even an explicit
 * `undefined` prop moves the renderer's own `stroke-width` within the element's
 * attributes, and a host's SVG golden would read that as a change. It is the
 * host's own number in the chart's user units, handed through as `strokeWidth`
 * always was, never a length this file picks.
 */
function seriesWidth(s: ChartSeries): Pick<ChartSeries, 'strokeWidth'> {
  return Object.fromEntries(DECLARED_WIDTH.flatMap((key) => (s[key] === undefined ? [] : [[key, s[key]]])));
}

/** A series' declared fill opacity, else the renderer's default (absent: none passed). */
function seriesFillOpacity(s: ChartSeries, fallback?: number): { fillOpacity?: number } {
  const opacity = s.fillOpacity ?? fallback;
  return opacity !== undefined ? { fillOpacity: opacity } : {};
}

function renderLine(ctx: ChartRenderContext): React.ReactElement {
  return (
    <LineChart {...ctx.commonProps}>
      {cartesianAxes(ctx)}
      {chartExtras(ctx)}
      {ctx.chartSeries.map((s, index) => (
        <Line
          key={s.dataKey}
          type={ctx.strokeType}
          dataKey={s.dataKey}
          name={s.name}
          stroke={s.color ?? ctx.chartColors[index % ctx.chartColors.length]}
          strokeWidth={s.strokeWidth ?? 2}
          {...seriesDash(s)}
          dot={s.dot !== false}
          fill={ctx.ink.gap}
          activeDot={s.activeDot !== false ? { r: 8, stroke: ctx.ink.gap } : false}
          animationDuration={ctx.animationDuration}
        />
      ))}
    </LineChart>
  );
}

function renderBar(ctx: ChartRenderContext): React.ReactElement {
  return (
    <BarChart {...ctx.commonProps}>
      {cartesianAxes(ctx)}
      {chartExtras(ctx)}
      {ctx.chartSeries.map((s, index) => (
        <Bar
          key={s.dataKey}
          dataKey={s.dataKey}
          name={s.name}
          fill={s.fill ?? s.color ?? ctx.chartColors[index % ctx.chartColors.length]}
          stackId={ctx.props.stacked ? 'stack' : undefined}
          radius={ctx.barGeometry.radius}
          maxBarSize={ctx.barGeometry.maxBarSize}
          animationDuration={ctx.animationDuration}
        />
      ))}
    </BarChart>
  );
}

function renderArea(ctx: ChartRenderContext): React.ReactElement {
  return (
    <AreaChart {...ctx.commonProps}>
      {cartesianAxes(ctx)}
      {chartExtras(ctx)}
      {ctx.chartSeries.map((s, index) => (
        <Area
          key={s.dataKey}
          type={ctx.strokeType}
          dataKey={s.dataKey}
          name={s.name}
          stroke={s.color ?? ctx.chartColors[index % ctx.chartColors.length]}
          fill={s.fill ?? s.color ?? ctx.chartColors[index % ctx.chartColors.length]}
          fillOpacity={s.fillOpacity ?? 0.6}
          {...seriesWidth(s)}
          {...seriesDash(s)}
          stackId={ctx.props.stacked ? 'stack' : undefined}
          activeDot={{ stroke: ctx.ink.gap }}
          animationDuration={ctx.animationDuration}
        />
      ))}
    </AreaChart>
  );
}

function renderPie(ctx: ChartRenderContext): React.ReactElement {
  const { props } = ctx;
  return (
    <PieChart>
      {chartExtras(ctx)}
      <Pie
        data={props.data}
        dataKey={ctx.chartSeries[0]?.dataKey ?? 'value'}
        nameKey={props.xAxisKey ?? 'name'}
        cx="50%"
        cy="50%"
        outerRadius={ctx.sizeStyles.height / 3}
        innerRadius={remPx(ctx.theme, props.innerRadius ?? 0)}
        fill={ctx.chartColors[0]}
        stroke={ctx.ink.gap}
        label={props.showValues ? sliceValue(ctx.ink) : false}
        animationDuration={ctx.animationDuration}
      >
        {props.data.map((entry, index) => (
          <Cell key={`cell-${index}`} fill={ctx.chartColors[index % ctx.chartColors.length]} />
        ))}
      </Pie>
      {pieCenterLabel(ctx)}
    </PieChart>
  );
}

function renderRadar(ctx: ChartRenderContext): React.ReactElement {
  return (
    <NamedRadar ctx={ctx}>
      <PolarGrid stroke={ctx.ink.grid.stroke} />
      {chartExtras(ctx)}
      {ctx.chartSeries.map((s, index) => (
        <Radar
          key={s.dataKey}
          dataKey={s.dataKey}
          name={s.name}
          stroke={s.color ?? ctx.chartColors[index % ctx.chartColors.length]}
          fill={s.fill ?? s.color ?? ctx.chartColors[index % ctx.chartColors.length]}
          fillOpacity={s.fillOpacity ?? 0.6}
          activeDot={{ stroke: ctx.ink.gap }}
          animationDuration={ctx.animationDuration}
        />
      ))}
    </NamedRadar>
  );
}

function renderScatter(ctx: ChartRenderContext): React.ReactElement {
  const { props } = ctx;
  return (
    <ScatterChart {...ctx.commonProps}>
      {props.showCartesianGrid !== false && chartGrid(ctx)}
      <XAxis
        dataKey={props.xAxisKey ?? 'name'}
        style={ctx.axisStyle}
        {...axisLines(ctx)}
        label={axisName(ctx, props.xAxisLabel)}
        tickMargin={ctx.axisConfig.tickMargin}
      />
      <YAxis
        dataKey={ctx.chartSeries[0]?.dataKey}
        style={ctx.axisStyle}
        {...axisLines(ctx)}
        label={axisName(ctx, props.yAxisLabel)}
        tickMargin={ctx.axisConfig.tickMargin}
      />
      {chartExtras(ctx)}
      <Scatter
        name={ctx.chartSeries[0]?.name ?? 'Data'}
        data={props.data}
        fill={ctx.chartColors[0]}
        animationDuration={ctx.animationDuration}
      />
    </ScatterChart>
  );
}

function composedSeries(ctx: ChartRenderContext, s: ChartSeries, index: number): React.ReactElement {
  const color = s.color ?? ctx.chartColors[index % ctx.chartColors.length];
  if (s.type === 'bar') {
    return (
      <Bar
        key={s.dataKey}
        dataKey={s.dataKey}
        name={s.name}
        fill={color}
        {...seriesFillOpacity(s)}
        radius={ctx.barGeometry.radius}
        maxBarSize={ctx.barGeometry.maxBarSize}
        animationDuration={ctx.animationDuration}
      />
    );
  }
  if (s.type === 'area') {
    return (
      <Area
        key={s.dataKey}
        type={ctx.strokeType}
        dataKey={s.dataKey}
        name={s.name}
        stroke={color}
        fill={color}
        {...seriesFillOpacity(s, 0.6)}
        {...seriesWidth(s)}
        {...seriesDash(s)}
        activeDot={{ stroke: ctx.ink.gap }}
        animationDuration={ctx.animationDuration}
      />
    );
  }
  return (
    <Line
      key={s.dataKey}
      type={ctx.strokeType}
      dataKey={s.dataKey}
      name={s.name}
      stroke={color}
      fill={ctx.ink.gap}
      {...seriesWidth(s)}
      {...seriesDash(s)}
      activeDot={{ stroke: ctx.ink.gap }}
      animationDuration={ctx.animationDuration}
    />
  );
}

function renderComposed(ctx: ChartRenderContext): React.ReactElement {
  return (
    <ComposedChart {...ctx.commonProps}>
      {cartesianAxes(ctx)}
      {chartExtras(ctx)}
      {ctx.chartSeries.map((s, index) => composedSeries(ctx, s, index))}
    </ComposedChart>
  );
}

const RENDERERS: Record<string, (ctx: ChartRenderContext) => React.ReactElement> = {
  line: renderLine,
  bar: renderBar,
  area: renderArea,
  pie: renderPie,
  radar: renderRadar,
  scatter: renderScatter,
  composed: renderComposed,
};

/** Render the Recharts element for the requested chart type. */
export function renderChartByType(props: ChartProps, theme: Theme): React.ReactElement {
  const renderer = RENDERERS[props.type ?? 'line'];
  const ctx = buildChartContext(props, theme);
  return renderer ? renderer(ctx) : <></>;
}

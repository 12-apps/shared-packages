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
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  useChartHeight,
  usePlotArea,
} from 'recharts';

import { PIE, presetOf } from './Chart.metrics';
import type { ChartProps, ChartSeries } from './Chart.types';
import { ChartLegendContent, ChartTooltipContent } from './ChartComposables';
import { buildChartContext, type ChartRenderContext } from './chart-context';
import { centreTexts } from './chart-reading.base';
import { uiInk } from '../../../tokens/ink';
import { remPx } from '../../../tokens/relative';

/**
 * Per-type Recharts renderers for the prop-driven Chart, dispatched from a
 * registry keyed by `ChartProps['type']`. Each renderer reads a prepared
 * {@link ChartRenderContext} so every function stays small.
 */

function chartExtras(ctx: ChartRenderContext): React.ReactNode[] {
  const { props } = ctx;
  const nodes: React.ReactNode[] = [];
  if (props.showTooltip !== false) {
    nodes.push(
      <Tooltip key="tooltip" content={<ChartTooltipContent valueFormatter={props.valueFormatter} />} />,
    );
  }
  if (props.showLegend !== false) {
    nodes.push(<Legend key="legend" content={<ChartLegendContent />} />);
  }
  return nodes;
}

/**
 * Gridlines: solid, and one step below the card border. A dashed line at the
 * border's own weight competes with the data drawn over it.
 */
function chartGrid(ctx: ChartRenderContext): React.ReactElement {
  return <CartesianGrid key="grid" stroke={ctx.gridStroke} strokeOpacity={ctx.gridOpacity} />;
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
      label={props.xAxisLabel}
      tickMargin={axisConfig.tickMargin}
      ticks={axisConfig.categoryTicks}
      tickFormatter={axisConfig.tickFormatter}
    />,
    <YAxis
      key="y"
      style={ctx.axisStyle}
      label={props.yAxisLabel}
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
          activeDot={s.activeDot !== false ? { r: 8 } : false}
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
          animationDuration={ctx.animationDuration}
        />
      ))}
    </AreaChart>
  );
}

/** Each centre line's size, over the chart's type size, and its weight. */
const CENTRE_TYPE = {
  title: { em: 1, fontWeight: 600 },
  label: { em: PIE.centreLabelEm, fontWeight: 500 },
  value: { em: PIE.centreValueEm, fontWeight: 700 },
} as const;
/** Where a centre line stands when the pair fits as it is, from the middle of the chart, over the chart's type size. */
const CENTRE_SHIFT = { title: 0, label: -0.6 * PIE.centreLabelEm, value: -0.6 * PIE.centreLabelEm + 1.4 * PIE.centreValueEm } as const;
/** How far figures and capitals reach above and below the middle of their line, over its type size: they stand on the baseline. */
const REACH = { up: 0.46, down: 0.26 } as const;
/** The blank beside a line's first and last letter, over its type size: it is in the measured length, and no slice can cut it. */
const SIDE_BLANK = 0.06;
/** A line's height over its type size, where the lines are stacked. */
const CENTRE_LINE = 1.5;

type CentreText = ReturnType<typeof centreTexts>[number];

/** Whether a line is inside the hole where the pair stands: across the hole at the edge of the line that is farther from its middle. */
function standsInHole({ part }: CentreText, length: number, hole: { radius: number; shift: number; type: number }): boolean {
  const size = CENTRE_TYPE[part].em * hole.type;
  const line = hole.shift + CENTRE_SHIFT[part] * hole.type;
  const away = Math.max(REACH.up * size - line, REACH.down * size + line);
  return length - SIDE_BLANK * size <= 2 * Math.sqrt(Math.max(0, hole.radius ** 2 - away ** 2));
}

/** The words that fit in `room`, with an ellipsis in place of the rest. `ends` is where each letter ends. */
function cutWords(words: string, ends: readonly number[], room: number, ellipsis: number): string {
  if ((ends.at(-1) ?? 0) <= room) return words;
  return `${words.slice(0, ends.filter((end) => end <= room - ellipsis).length).trimEnd()}…`;
}

/**
 * A donut's centre. A pair or a title that fits stands about the middle of the
 * chart. A half alone, and words the ring would cut, are stacked in the middle
 * of the hole, smaller where it is narrower than they are.
 */
function PieCentre({ ctx, parts, radius }: { ctx: ChartRenderContext; parts: CentreText[]; radius: number }): React.ReactElement {
  const plot = usePlotArea();
  const height = useChartHeight() ?? 0;
  const text = React.useRef<SVGTextElement>(null);
  /** For each line, where each of its letters ends at its full size. */
  const [ends, setEnds] = React.useState<number[][]>([]);
  React.useLayoutEffect(() => {
    const lines = [...(text.current?.querySelectorAll('tspan') ?? [])];
    // Only a browser that lays text out can tell.
    if (!lines.every((line) => 'getSubStringLength' in line)) return;
    setEnds(lines.map((line) => Array.from(line.textContent ?? '', (_, i) => line.getSubStringLength(0, i + 1))));
  }, []);

  const type = remPx(ctx.theme, presetOf(ctx.props.size).fontPx);
  const middle = plot ? plot.y + plot.height / 2 : height / 2;
  const hole = { radius, shift: height / 2 - middle, type };
  const lengths = parts.map((_, i) => ends[i]?.at(-1) ?? 0);
  const alone = parts.length === 1 && parts[0]?.part !== 'title';
  const inPlace = !alone && parts.every((line, i) => standsInHole(line, lengths[i] ?? 0, hole));

  const room = radius * PIE.holeWidth;
  const shares = lengths.map((length) => (inPlace || length <= room ? 1 : Math.max(room / length, PIE.centreLeastShare)));
  const heights = parts.map(({ part }, i) => CENTRE_TYPE[part].em * (shares[i] ?? 1) * type * CENTRE_LINE);
  const top = middle - heights.reduce((sum, one) => sum + one, 0) / 2;
  const stacked = heights.map((one, i) => top + heights.slice(0, i).reduce((sum, before) => sum + before, 0) + one / 2);

  const ink = ctx.props.variant === 'neon' ? uiInk(ctx.theme).dataVizNeon.accent : ctx.theme.palette.text.primary;
  return (
    <text ref={text} textAnchor="middle" dominantBaseline="middle" style={{ fontSize: ctx.sizeStyles.fontSize }}>
      {parts.map(({ part, words }, i) => {
        const { em, fontWeight } = CENTRE_TYPE[part];
        const share = shares[i] ?? 1;
        return (
          <tspan
            key={part}
            x="50%"
            y={inPlace ? height / 2 + CENTRE_SHIFT[part] * type : stacked[i]}
            style={{ fontSize: `${em * share}em`, fontWeight, fill: part === 'label' ? ctx.theme.palette.text.secondary : ink }}
          >
            {inPlace ? words : cutWords(words, ends[i] ?? [], room / share, em * type)}
          </tspan>
        );
      })}
    </text>
  );
}

function pieCenterLabel(ctx: ChartRenderContext): React.ReactNode {
  const radius = remPx(ctx.theme, ctx.props.innerRadius ?? 0);
  const parts = centreTexts(ctx.props.centerLabel);
  if (parts.length === 0 || radius <= 0) return null;
  // New words are measured anew, before they are seen.
  return <PieCentre key={JSON.stringify([ctx.sizeStyles.fontSize, parts])} ctx={ctx} parts={parts} radius={radius} />;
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
        label={props.showValues ?? false}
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
    <RadarChart {...ctx.commonProps}>
      <PolarGrid stroke={ctx.gridStroke} />
      {/* The axis's style carries the text's fill, and its outline is a closed shape. */}
      <PolarAngleAxis dataKey={ctx.props.xAxisKey ?? 'name'} style={ctx.axisStyle} axisLine={{ style: { fill: 'none' } }} />
      <PolarRadiusAxis style={ctx.axisStyle} />
      {chartExtras(ctx)}
      {ctx.chartSeries.map((s, index) => (
        <Radar
          key={s.dataKey}
          dataKey={s.dataKey}
          name={s.name}
          stroke={s.color ?? ctx.chartColors[index % ctx.chartColors.length]}
          fill={s.fill ?? s.color ?? ctx.chartColors[index % ctx.chartColors.length]}
          fillOpacity={s.fillOpacity ?? 0.6}
          animationDuration={ctx.animationDuration}
        />
      ))}
    </RadarChart>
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
        label={props.xAxisLabel}
        tickMargin={ctx.axisConfig.tickMargin}
      />
      <YAxis
        dataKey={ctx.chartSeries[0]?.dataKey}
        style={ctx.axisStyle}
        label={props.yAxisLabel}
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
      {...seriesWidth(s)}
      {...seriesDash(s)}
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

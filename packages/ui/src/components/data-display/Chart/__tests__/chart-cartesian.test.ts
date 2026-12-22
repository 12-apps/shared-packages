import { getNiceTickValues } from 'recharts';
import { describe, expect, it } from 'vitest';

import golden from './chart-cartesian.golden.json';
import { chartMargin, presetOf, resolveSeries } from '../Chart.metrics';
import type { ChartProps } from '../Chart.types';
import { barDesignPx, resolveAxisConfig } from '../chart-axis.base';
import { cartesianLayout, type CartesianInput, type CartesianKind, type CartesianLayout } from '../chart-cartesian';
import { niceTicks } from '../chart-scale';

/** What the web chart painted (recharts 3.9.2, Chromium, 390px wide), one case a line. */
interface Painted {
  name: string;
  props: Record<string, unknown>;
  bottom: number;
  height: number;
  text: Record<string, number>;
  x: Array<[at: number, textAt: number, text: string]>;
  y: Array<[at: number, textAt: number, text: string]>;
  h: number[];
  v: number[];
  lines: number[][];
  areas: number[][];
  bars: number[];
  dots: number[][];
}

const PAINTED = golden as unknown as Painted[];
const brl = (value: number): string => `R$\u00a0${(value / 100).toLocaleString('pt-BR')}`;

function inputOf(painted: Painted): CartesianInput {
  const props = painted.props as unknown as ChartProps;
  const xAxisKey = props.xAxisKey ?? 'name';
  const { fontPx, tickMarginPx: tickMargin } = presetOf(props.size);
  const axis = resolveAxisConfig(props, tickMargin);
  return {
    kind: props.type as CartesianKind,
    data: props.data,
    series: resolveSeries(props.data, props.series, xAxisKey, ['#000']),
    xAxisKey,
    stacked: props.stacked ?? false,
    curved: props.curved ?? true,
    allowDecimals: props.allowDecimalTicks ?? true,
    width: 358,
    height: painted.height,
    inset: { ...chartMargin(props), bottom: painted.bottom },
    tickMargin,
    tickLine: fontPx * 1.5,
    gridText: 16 / fontPx,
    categoryTicks: axis.categoryTicks,
    formatCategory: axis.tickFormatter,
    formatValue: painted.props.fmt === 'brl' ? brl : String,
    // A label the web dropped was never measured there; near enough decides the same.
    measure: (text) => painted.text[text] ?? text.length * 8,
    valueLabel: props.yAxisLabel,
    bar: barDesignPx(props),
  };
}

const numbers = (path: string): number[] => (path.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);

function expectClose(actual: readonly number[], expected: readonly number[], what: string): void {
  expect(actual.length, `${what}: how many numbers`).toBe(expected.length);
  const worst = actual.reduce((most, value, index) => Math.max(most, Math.abs(value - (expected[index] ?? 0))), 0);
  expect(worst, what).toBeLessThan(0.06);
}

const places = (ticks: CartesianLayout['categoryAxis']): number[] => ticks.flatMap((tick) => [tick.at, tick.textAt]);
const ascending = (values: readonly number[]): number[] => [...values].sort((a, b) => a - b);

describe('cartesianLayout beside what recharts painted', () => {
  it.each(PAINTED.map((painted) => [painted.name, painted] as const))('%s', (_, painted) => {
    const layout = cartesianLayout(inputOf(painted));
    const marks = layout.marks;

    expect(layout.categoryAxis.map((tick) => tick.text)).toEqual(painted.x.map(([, , text]) => text));
    expect((layout.valueAxis ?? []).map((tick) => tick.text)).toEqual(painted.y.map(([, , text]) => text));
    expectClose(places(layout.categoryAxis), painted.x.flatMap(([at, textAt]) => [at, textAt]), 'category axis');
    expectClose(places(layout.valueAxis ?? []), painted.y.flatMap(([at, textAt]) => [at, textAt]), 'value axis');
    expectClose(ascending(layout.grid.horizontal), painted.h, 'horizontal grid');
    expectClose(ascending(layout.grid.vertical), painted.v, 'vertical grid');

    const linesFirst = [...marks.filter((mark) => mark.kind === 'line'), ...marks.filter((mark) => mark.kind === 'area')];
    expectClose(linesFirst.flatMap((mark) => numbers(mark.line)), painted.lines.flat(), 'lines');
    expectClose(marks.filter((mark) => mark.kind === 'area').flatMap((mark) => numbers(mark.fill)), painted.areas.flat(), 'areas');
    expectClose(marks.filter((mark) => mark.kind === 'bar').flatMap((mark) => numbers(mark.fill)), painted.bars, 'bars');
    const dotted = marks.filter((mark) => mark.kind === 'line' || (mark.kind === 'area' && mark.points.length === 1));
    expectClose(dotted.flatMap((mark) => mark.points.flatMap(({ x, y }) => [x, y])), painted.dots.flat(), 'dots');
  });
});

describe('cartesianLayout where the web has nothing to compare with', () => {
  const input = (over: Partial<CartesianInput>): CartesianInput => {
    const [line] = PAINTED;
    if (!line) throw new Error('no painted case');
    return { ...inputOf(line), ...over };
  };

  it('places each value at its own category when a row between them has none', () => {
    const data = [
      { name: 'a', v: 1 },
      { name: null, v: 3 },
      { name: 'c', v: 2 },
    ] as unknown as ChartProps['data'];
    const layout = cartesianLayout(input({ data, series: [{ dataKey: 'v' }] }));
    expect(layout.rows[1]).toBeNull();
    expect(layout.marks[0]?.points.map(({ x }) => x)).toEqual([layout.rows[0], layout.rows[2]]);
  });

  it.each([0, 20])('draws nothing in a box %ipx wide', (width) => {
    const layout = cartesianLayout(input({ width }));
    expect(layout.marks).toEqual([]);
    expect(layout.valueAxis).toBeNull();
    expect(layout.grid).toEqual({ horizontal: [], vertical: [] });
  });
});

describe('niceTicks beside getNiceTickValues', () => {
  /** A fixed walk over ranges of every size, so a failure repeats. */
  const ranges = Array.from({ length: 4000 }, (_, index): [number, number] => {
    const noise = (salt: number): number => Math.abs(Math.sin(index * 12.9898 + salt) * 43758.5453) % 1;
    const scale = 10 ** Math.floor(noise(1) * 12 - 4);
    const digits = index % 3 === 0 ? 0 : 4;
    const low = Number(((noise(2) - 0.5) * scale).toFixed(digits));
    const high = Number((low + noise(3) * scale).toFixed(digits));
    return index % 2 === 0 ? [Math.min(0, low), Math.max(0, high)] : [low, high];
  });

  it.each([true, false])('gives the same ticks, decimals %s', (decimals) => {
    const different = ranges.filter(([low, high]) => {
      const expected = getNiceTickValues([low, high], 5, decimals);
      const actual = niceTicks(low, high, 5, decimals);
      return actual.length !== expected.length || actual.some((tick, index) => Math.abs(tick - (expected[index] ?? NaN)) > Math.abs(tick) * 1e-9);
    });
    expect(different).toEqual([]);
  });
});

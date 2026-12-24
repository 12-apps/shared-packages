import { describe, expect, it } from 'vitest';

import golden from './chart-polar.golden.json';
import { chartMargin, presetOf, resolveSeries, SCATTER } from '../Chart.metrics';
import type { ChartProps } from '../Chart.types';
import { resolveCategoryLabels } from '../chart-axis.base';
import { cartesianLayout, numberOf } from '../chart-cartesian';
import { pieRing, pieSlices, pieTarget, radarFit, radarLayout, radarNames, radarTarget, rowAngles, sliceSpans, touches, type RadarInput, type RadarLayout } from '../chart-polar';
import { scatterTarget } from '../chart-target.base';

/** What the web chart painted (recharts 3.9.2, Chromium), one case a line. */
interface Painted {
  name: string;
  props: ChartProps;
  width: number;
  height: number;
  legend: number;
  slices: number[][];
  lines: number[][];
  labels: Array<[side: string, text: string]>;
  rings: number[][];
  spokes: number[][];
  names: Array<[x: number, middle: number, side: string, text: string]>;
  ticks: Array<[x: number, text: string]>;
  shapes: number[][];
  text: Record<string, number>;
  x: Array<[at: number, text: string]>;
  y: Array<[at: number, text: string]>;
  h: number[];
  v: number[];
  dots: number[][];
}

const PAINTED = golden as unknown as Painted[];
const LINE = 24;

const of = (type: ChartProps['type'], except: readonly string[] = []): Array<readonly [string, Painted]> =>
  PAINTED.filter(({ name, props }) => props.type === type && !except.includes(name)).map((painted) => [painted.name, painted] as const);

const named = (name: string): Painted => {
  const painted = PAINTED.find((one) => one.name === name);
  if (!painted) throw new Error(`no golden case "${name}"`);
  return painted;
};

const numbers = (d: string): number[] => (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);

function expectClose(actual: readonly number[], expected: readonly number[], what: string, within = 0.06): void {
  expect(actual.length, `${what}: how many numbers`).toBe(expected.length);
  const worst = actual.reduce((most, value, index) => Math.max(most, Math.abs(value - (expected[index] ?? 0))), 0);
  expect(worst, what).toBeLessThan(within);
}

function pieOf({ props, width, height, legend }: Painted, labels: number[] | null = null) {
  const key = resolveSeries(props.data, props.series, 'name', ['#000'])[0]?.dataKey ?? 'value';
  const spans = sliceSpans(props.data.map((row) => numberOf(row[key])));
  const wanted = { outer: (props.height ?? presetOf(props.size).heightPx) / 3, inner: props.innerRadius ?? 0 };
  const room = { width, height, legend, line: LINE };
  const ring = pieRing(spans, labels, wanted, room);
  if (!ring) throw new Error('no room for a pie');
  const cut = pieSlices(spans, ring, LINE);
  return { ring, spans, slices: cut, target: pieTarget(spans, cut, ring, room), numbers: cut.map(({ d }) => numbers(d)) };
}

const radarInput = ({ props, width, height, legend }: Painted, over: Partial<RadarInput> = {}): RadarInput => ({
  data: props.data,
  series: resolveSeries(props.data, props.series, 'name', ['#000']),
  xAxisKey: 'name',
  width,
  height,
  legend,
  margin: chartMargin(props),
  line: presetOf(props.size).fontPx * 1.5,
  em: presetOf(props.size).fontPx,
  allowDecimals: false,
  formatValue: String,
  measure: () => 0,
  ...over,
});

function radarOf(painted: Painted, over?: Partial<RadarInput>): RadarLayout {
  const layout = radarLayout(radarInput(painted, over));
  if (!layout) throw new Error('no room for a radar');
  return layout;
}

describe('a pie beside what recharts painted', () => {
  // Drawn otherwise here, each by a test of its own below.
  const OTHER = ['pie: a negative', 'pie: one row', 'donut: one row', 'pie: a slice of 100%', 'pie: 320 long', 'pie: wide of its box', 'pie: low'];

  it.each(of('pie', OTHER))('%s', (_, painted) => {
    const { slices, numbers: drawn } = pieOf(painted);
    expectClose(drawn.flat(), painted.slices.flat(), 'slices');
    if (!painted.props.showValues) return;
    expectClose(slices.flatMap(({ label: { from, to } }) => [from.x, from.y, to.x, to.y]), slices.flatMap(({ row }) => painted.lines[row] ?? []), 'label lines');
    // The web also draws the line of a row that has no slice.
    expect(slices.map(({ label }) => label.side)).toEqual(slices.map(({ row }) => painted.labels[row] ?? []).map(([side]) => side));
  });

  it.each([['pie: one row'], ['pie: a slice of 100%']])('%s is a whole circle, in two arcs and with no edge to its centre', (name) => {
    const painted = named(name);
    const { slices, numbers: drawn } = pieOf(painted);
    expect(slices).toHaveLength(1);
    const [x = 0, y = 0, r = 0] = painted.slices[0] ?? [];
    expectClose(drawn.flat(), [x, y, r, r, 0, 0, 0, x - 2 * r, y, r, r, 0, 0, 0, x, y], 'circle');
    expect(slices[0]?.d).not.toContain('L');
    const line = painted.lines.find(([from = 0]) => from < painted.width / 2) ?? [];
    expectClose([slices[0]?.label.from, slices[0]?.label.to].flatMap((point) => [point?.x ?? 0, point?.y ?? 0]), line, 'label line');
  });

  it('draws a whole ring as two closed circles', () => {
    const { ring, slices } = pieOf(named('donut: one row'));
    expect(ring.inner).toBe(60);
    expect(slices[0]?.d.match(/[MZ]/g)).toEqual(['M', 'Z', 'M', 'Z']);
  });

  it('gives a negative value no slice, and the others their share of what is left', () => {
    const { spans } = pieOf(named('pie: a negative'));
    expect(spans).toEqual([{ from: 0, to: 216 }, null, { from: 216, to: 360 }]);
  });

  it('has no slice at all when nothing is over zero', () => {
    expect(sliceSpans([0, -4, null])).toEqual([null, null, null]);
    expect(sliceSpans([])).toEqual([]);
  });
});

describe('a pie inside its box', () => {
  it.each([['pie: 320 long'], ['pie: wide of its box'], ['pie: low']])('%s: smaller than the web, which cuts it', (name) => {
    const painted = named(name);
    const { ring } = pieOf(painted);
    expect(painted.slices[0]?.[2]).toBeGreaterThan(ring.outer);
    expect(ring.cx - ring.outer).toBeGreaterThanOrEqual(5);
    expect(ring.cy + ring.outer).toBeLessThanOrEqual(painted.height - 5 - painted.legend + 0.01);
  });

  it.each([288, 326, 390, 700])('keeps every label in a box %i wide', (width) => {
    const painted = { ...named('pie: labels'), width };
    const { slices } = pieOf(painted, [60, 60, 60, 60]);
    for (const { label } of slices) {
      const ends = { start: [label.to.x, label.to.x + 60], end: [label.to.x - 60, label.to.x], middle: [label.to.x - 30, label.to.x + 30] };
      expect(Math.min(...ends[label.side])).toBeGreaterThanOrEqual(-0.01);
      expect(Math.max(...ends[label.side])).toBeLessThanOrEqual(width + 0.01);
      expect(label.textY - LINE / 2).toBeGreaterThanOrEqual(-0.01);
      expect(label.textY + LINE / 2).toBeLessThanOrEqual(painted.height - painted.legend + 0.01);
    }
  });

  it('is smaller for a long label, with its hole in proportion', () => {
    const { ring } = pieOf({ ...named('donut: one row'), width: 326 }, [60]);
    expect(ring.outer).toBeCloseTo(326 / 2 - 60 - 20);
    expect(ring.inner / ring.outer).toBeCloseTo(60 / (400 / 3));
  });

  it('keeps its size for a label that not even half of the circle has room for: that one is left out', () => {
    const painted = named('pie: labels');
    expect(pieOf({ ...named('donut: one row'), width: 326 }, [900]).ring.outer).toBeCloseTo(400 / 3);
    expect(pieOf(painted, [900, 60, 60, 60]).ring.outer).toBeCloseTo(pieOf(painted, [0, 60, 60, 60]).ring.outer);
  });

  it('is not drawn where the legend leaves nothing', () => {
    expect(pieRing([{ from: 0, to: 360 }], null, { outer: 20, inner: 0 }, { width: 326, height: 30, legend: 28, line: LINE })).toBeNull();
  });
});

describe('a press on a pie', () => {
  it('finds each slice from its own middle, a very small one too', () => {
    const { slices, target } = pieOf(named('pie: very small slices'));
    expect(slices.map(({ middle }) => target.rowAt(middle))).toEqual([0, 1, 2, 3]);
  });

  it('finds nothing outside the circle nor in the hole', () => {
    const { ring, target } = pieOf(named('donut: one row'));
    expect(target.rowAt({ x: ring.cx, y: ring.cy })).toBeNull();
    expect(target.rowAt({ x: ring.cx + ring.outer + 1, y: ring.cy })).toBeNull();
    expect(target.rowAt({ x: ring.cx + ring.outer - 1, y: ring.cy })).toBe(0);
  });
});

describe('a radar beside what recharts painted', () => {
  // recharts by itself writes its last value over the name to the right; both renderers leave that value out.
  const OVER_A_NAME: Record<string, string> = { 'radar: a null': '4', 'radar: 320 long': '60' };

  // The web's circle is 3 px there; a row with no name puts its value on another spoke, and two rows of one name share theirs.
  it.each(of('radar', ['radar: low', 'radar: null name', 'radar: a name twice', 'radar: no rows']))('%s', (name, painted) => {
    const layout = radarOf(painted);
    const ticks = painted.ticks.filter(([, text]) => text !== OVER_A_NAME[name]);
    expectClose(numbers(layout.rings), painted.rings.flat(), 'rings');
    expectClose(numbers(layout.spokes), painted.spokes.flat(), 'spokes');
    expect(layout.names.map(({ text, side }) => [side, text])).toEqual(painted.names.map(([, , side, text]) => [side, text]));
    expectClose(layout.names.flatMap(({ x, y }) => [x, y]), painted.names.flatMap(([x, middle]) => [x, middle]), 'names', 0.8);
    expect(layout.ticks.map(({ text }) => text)).toEqual(ticks.map(([, text]) => text));
    expectClose(layout.ticks.map(({ x }) => x), ticks.map(([x]) => x), 'ticks');
    // recharts closes a shape by drawing its first point again.
    expectClose(layout.shapes.flatMap(({ d }) => [...numbers(d), ...numbers(d).slice(0, 2)]), painted.shapes.flat(), 'shapes');
  });

  it('leaves out a row with no name, and keeps every value on its own spoke', () => {
    const painted = named('radar: null name');
    const layout = radarOf(painted);
    expectClose(numbers(layout.spokes), painted.spokes.flat(), 'spokes');
    expect(layout.angles[1]).toBeNull();
    // c, the third row, is 1 of 4 along its spoke.
    expect(layout.shapes[0]?.points[2]?.x).toBeCloseTo(163 + (painted.spokes[1]?.[2] ?? 0) / 4 - 163 / 4, 1);
  });

  it('gives two rows of one name a spoke each', () => {
    expect(radarOf(named('radar: a name twice')).angles).toEqual([90, 0, -90, -180]);
  });

  it.each([['radar: low'], ['radar: no rows']])('%s: nothing is drawn', (name) => {
    expect(radarLayout(radarInput(named(name)))).toBeNull();
  });
});

describe('a radar inside its box', () => {
  const NAME = 90;

  it.each([288, 326, 390, 900])('keeps every name in a box %i wide', (width) => {
    const painted = { ...named('radar'), width };
    const layout = radarOf(painted, { measure: () => NAME });
    const floor = painted.height - 20 - painted.legend;
    for (const { x, y, side } of layout.names) {
      const left = { start: x, end: x - NAME, middle: x - NAME / 2 }[side];
      expect(left).toBeGreaterThanOrEqual(-0.01);
      expect(left + NAME).toBeLessThanOrEqual(width + 0.01);
      expect(y - 12).toBeGreaterThanOrEqual(0);
      expect(y + 12).toBeLessThanOrEqual(floor + 0.01);
    }
  });

  it('writes every second value, then only both ends, in a smaller circle', () => {
    const at = (height: number): string[] => radarOf({ ...named('radar'), height }).ticks.map(({ text }) => text);
    expect(at(400)).toEqual(['0', '2500', '5000', '7500', '10000']);
    expect(at(220)).toEqual(['0', '5000', '10000']);
    expect(at(150)).toEqual(['0', '10000']);
  });

  it.each([
    [30, ['0', '2500', '5000', '7500', '10000']],
    [60, ['0', '2500', '5000', '7500']],
  ])('values %i px long: leaves out the one that would run over a name', (length, texts) => {
    const layout = radarOf({ ...named('radar'), height: 320 }, { measure: (text) => (Number.isNaN(Number(text)) ? 50 : length) });
    expect(layout.ticks.map(({ text }) => text)).toEqual(texts);
    expect(layout.ticks.map((tick) => tick.length)).toEqual(texts.map(() => length));
  });
});

describe('the room of a radar’s names', () => {
  const fit = (names: Array<string | null>, length: number, wanted = 100) => radarFit(wanted, 300, names, rowAngles(names), () => length);

  it('gives a name at the top or the bottom the whole width, and the one beside the circle what is left of its half', () => {
    expect(fit(['top', 'right', 'bottom', null, 'left'], 30).rooms.map(({ name, room }) => [name, Math.round(room)])).toEqual([
      ['top', 300],
      ['right', 42],
      ['bottom', 300],
      ['left', 42],
    ]);
  });

  it('never makes the circle smaller for a name at the top or the bottom', () => {
    expect(fit(['top'], 900).outer).toBe(100);
    const measure = (name: string): number => (name === 'top' || name === 'bottom' ? 900 : 60);
    const names = ['top', 'right', 'bottom', 'left'];
    expect(radarFit(100, 300, names, rowAngles(names), measure).outer).toBe(150 - 60 - 8);
  });
});

describe('a value over a name', () => {
  const EM = 16;
  /** Four names 50 px long about a circle of 100 with its middle at 0,0: the second is straight right, from 108 to 158. */
  const names = () => radarNames({ cx: 0, cy: 0, outer: 100 }, ['a', 'b', 'c', 'd'], [90, 0, -90, 180], EM, () => 50);
  const over = (x: number, length = 20): string[] => names().filter((name) => touches({ x, text: '', length }, 0, name, EM)).map(({ text }) => text);

  it('stands every name where recharts writes it', () => {
    expect(names().map(({ text, x, y, side }) => [text, Math.round(x) + 0, Math.round(y) + 0, side])).toEqual([
      ['a', 0, -113, 'middle'],
      ['b', 108, 0, 'start'],
      ['c', 0, 114, 'middle'],
      ['d', -108, 0, 'end'],
    ]);
  });

  it('is one whose turned line reaches the name’s first letter', () => {
    // The line's middle is 5.464 right of its place, and it is 16 across.
    expect(over(94)).toEqual([]);
    expect(over(95)).toEqual(['b']);
    expect(over(100)).toEqual(['b']);
  });

  it('is one long enough to run down into the name at the bottom', () => {
    expect(over(0, 105)).toEqual([]);
    expect(over(0, 107)).toEqual(['c']);
  });
});

describe('a press on a radar', () => {
  const pressed = () => {
    const painted = named('radar: a null');
    const drawn = radarOf(painted);
    return { layout: drawn, target: radarTarget(drawn, radarInput(painted), () => []) };
  };

  it('takes the nearest spoke, on both sides of every one', () => {
    const { layout, target } = pressed();
    const at = (degrees: number): number | null =>
      target.rowAt({ x: layout.cx + 50 * Math.cos((degrees * Math.PI) / 180), y: layout.cy - 50 * Math.sin((degrees * Math.PI) / 180) });
    expect([90, 50, 40, 0, -40, -50, -90, -130, -140, 180, 140, 130].map(at)).toEqual([0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 0]);
  });

  it('finds nothing outside the circle', () => {
    const { layout, target } = pressed();
    expect(target.rowAt({ x: layout.cx + layout.outer + 1, y: layout.cy })).toBeNull();
  });

  it('stands the tooltip on the spoke, as far out as the press', () => {
    const { layout, target } = pressed();
    expect(target.anchorOf(1, { x: layout.cx, y: layout.cy - 30 })).toEqual({ x: layout.cx + 30, y: layout.cy });
    expect(target.cursorOf(1)?.d).toBe('M163,200L273.4,200');
  });
});

function scatterOf({ props, width, height, legend, text }: Painted) {
  const xAxisKey = props.xAxisKey ?? 'name';
  const { fontPx, tickMarginPx } = presetOf(props.size);
  const axis = resolveCategoryLabels(props);
  const margin = chartMargin(props);
  const layout = cartesianLayout({
    kind: 'line',
    data: props.data,
    series: resolveSeries(props.data, props.series, xAxisKey, ['#000']).slice(0, 1),
    xAxisKey,
    stacked: false,
    curved: true,
    allowDecimals: true,
    width,
    height,
    inset: { ...margin, left: 0, bottom: margin.bottom + legend + 30 },
    tickMargin: tickMarginPx,
    tickLine: fontPx * 1.5,
    gridText: 16 / fontPx,
    categoryTicks: axis.categoryTicks,
    formatCategory: axis.tickFormatter,
    formatValue: String,
    measure: (label) => text[label] ?? label.length * 8,
    banded: true,
    plotFrom: margin.left + SCATTER.axisWidth,
    bar: { radius: 0, maxSize: 0 },
  });
  const dots = layout.marks[0]?.byRow ?? [];
  return { layout, dots, target: scatterTarget(layout, dots, { width, height }) };
}

describe('a scatter beside what recharts painted', () => {
  // The web cuts a value wider than its axis, wraps a long name over its neighbours, and draws a low one inside out.
  it.each(of('scatter', ['scatter: wide values', 'scatter: 320 long', 'scatter: low']))('%s', (_, painted) => {
    const { layout, dots } = scatterOf(painted);
    expect(layout.categoryAxis.map(({ text }) => text)).toEqual(painted.x.map(([, text]) => text));
    expectClose(layout.categoryAxis.map(({ at }) => at), painted.x.map(([at]) => at), 'categories');
    expect((layout.valueAxis ?? []).map(({ text }) => text)).toEqual(painted.y.map(([, text]) => text));
    expectClose((layout.valueAxis ?? []).map(({ at }) => at), painted.y.map(([at]) => at), 'values');
    expectClose(dots.flatMap((dot) => (dot ? [dot.x, dot.y] : [])), painted.dots.flat(), 'dots');
    if (painted.props.showCartesianGrid === false) return;
    expectClose([...layout.grid.horizontal].sort((a, b) => a - b), painted.h, 'horizontal grid');
    expectClose([...new Set(layout.grid.vertical)].sort((a, b) => a - b), painted.v, 'vertical grid');
  });

  it('makes room for a value wider than the axis', () => {
    const { layout } = scatterOf(named('scatter: wide values'));
    const widest = Math.max(...(layout.valueAxis ?? []).map(({ text }) => named('scatter: wide values').text[text] ?? text.length * 8));
    expect(layout.plot.x0 - 6 - 14 - widest).toBeGreaterThanOrEqual(-0.5);
    expect(layout.plot.x0).toBeGreaterThan(80);
  });
});

describe('a press on a scatter', () => {
  const { layout, dots, target } = scatterOf(named('scatter: a null'));

  it("takes the nearest dot within a finger's reach, and nothing past it", () => {
    const { x = 0, y = 0 } = dots[2] ?? {};
    expect(target.rowAt({ x: x + 21, y })).toBe(2);
    expect(target.rowAt({ x: x + 23, y })).toBeNull();
  });

  it('crosses the plot through the dot, and has nothing for a row with none', () => {
    const { x = 0, y = 0 } = dots[0] ?? {};
    expect(target.cursorOf(0)?.d).toBe(`M${x},20V${layout.plot.y1}M80,${y}H296`);
    expect(target.cursorOf(1)).toBeNull();
    expect(target.anchorOf(1, { x: 0, y: 0 })).toBeNull();
  });
});

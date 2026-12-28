import { PIE, RADAR } from './Chart.metrics';
import type { ChartDataPoint, ChartSeries } from './Chart.types';
import { numberOf } from './chart-cartesian';
import type { ChartPoint } from './chart-paths';
import { nearestRow, type ChartTarget } from './chart-target.base';
import { valueDomain } from './chart-scale';

/**
 * WHERE EVERYTHING OF A PIE AND A RADAR GOES, in px. The rules are recharts'
 * (the web draws with it), held by a test to the coordinates measured in the
 * web chart. Where the web lets a slice or a name leave the box, the circle is
 * made smaller instead. It draws nothing and knows no renderer.
 */

/** Which side of its point a text stands on. */
export type Side = 'start' | 'middle' | 'end';

interface Circle {
  cx: number;
  cy: number;
  /** Its radius. */
  outer: number;
}

const FULL = 360;
const radians = (degrees: number): number => (degrees * Math.PI) / 180;

/** A point of a circle: 0° to the right, growing against the clock. */
const around = ({ cx, cy }: Pick<Circle, 'cx' | 'cy'>, radius: number, degrees: number): ChartPoint => ({
  x: cx + radius * Math.cos(radians(degrees)),
  y: cy - radius * Math.sin(radians(degrees)),
});

const place = ({ x, y }: ChartPoint): string => `${Math.round(x * 1000) / 1000},${Math.round(y * 1000) / 1000}`;

/** How far a text of `width` at `degrees` lets the circle grow before it leaves a box `half` wide each side. */
const roomBeside = (half: number, width: number, degrees: number): number => (half - width) / Math.max(Math.abs(Math.cos(radians(degrees))), 1e-6);

/** The wanted radius, or a smaller one that fits its texts; never under half of it: a text is shortened then. */
const fitted = (wanted: number, limits: readonly number[]): number => Math.max(Math.min(wanted, ...limits), wanted / 2);

// ---- Pie ------------------------------------------------------------------

/** One slice's share of the circle, in degrees; `null` for a row that has none. */
type Span = { from: number; to: number } | null;

/** Only a value over zero has a share: a negative one has no area to be drawn with. */
export function sliceSpans(values: ReadonlyArray<number | null>): Span[] {
  const total = values.reduce<number>((sum, value) => sum + Math.max(value ?? 0, 0), 0);
  let from = 0;
  return values.map((value) => {
    if (value === null || value <= 0) return null;
    const span = { from, to: from + (value / total) * FULL };
    from = span.to;
    return span;
  });
}

export interface PieSlice {
  row: number;
  d: string;
  /** Where its tooltip stands: the middle of the slice. */
  middle: ChartPoint;
  /** The line to its value, and the middle of the value's own text, clear of the line's end. */
  label: { from: ChartPoint; to: ChartPoint; side: Side; textY: number };
}

export interface Ring extends Circle {
  /** The hole's radius; 0 for a whole pie. */
  inner: number;
}

/** An arc from one angle to another; a whole turn takes two, since one arc ending where it starts draws nothing. */
function arc(ring: Ring, radius: number, from: number, to: number): string {
  const stops = Math.abs(to - from) >= FULL - 1e-3 ? [(from + to) / 2, to] : [to];
  const large = Math.abs(to - from) > FULL / 2 && stops.length === 1 ? 1 : 0;
  return stops.map((stop) => `A${radius},${radius},0,${large},${to > from ? 0 : 1},${place(around(ring, radius, stop))}`).join('');
}

function slicePath(ring: Ring, { from, to }: NonNullable<Span>): string {
  const whole = to - from >= FULL - 1e-3;
  const outer = `M${place(around(ring, ring.outer, from))}${arc(ring, ring.outer, from, to)}`;
  if (ring.inner > 0) return `${outer}${whole ? 'ZM' : 'L'}${place(around(ring, ring.inner, to))}${arc(ring, ring.inner, to, from)}Z`;
  // A whole pie has no edge to draw to its centre.
  return whole ? `${outer}Z` : `${outer}L${place({ x: ring.cx, y: ring.cy })}Z`;
}

const sideOf = (offset: number): Side => (Math.abs(offset) < 1e-5 ? 'middle' : offset > 0 ? 'start' : 'end');

export function pieSlices(spans: readonly Span[], ring: Ring, line: number): PieSlice[] {
  return spans.flatMap((span, row) => {
    if (!span) return [];
    const middle = (span.from + span.to) / 2;
    const from = around(ring, ring.outer, middle);
    const to = around(ring, ring.outer + PIE.labelLine, middle);
    const label = { from, to, side: sideOf(to.x - ring.cx), textY: to.y - (Math.sin(radians(middle)) * line) / 2 };
    return [{ row, d: slicePath(ring, span), middle: around(ring, (ring.inner + ring.outer) / 2, middle), label }];
  });
}

interface Room {
  width: number;
  height: number;
  /** The legend's height. */
  legend: number;
  /** Height of a line of text. */
  line: number;
}

interface WantedRing {
  outer: number;
  inner: number;
  /** The smallest hole the centre's words fit in; none for a pie with no centre. */
  leastInner?: number;
}

interface PieRing extends Ring {
  /** The rows whose value is left out for the centre's words to fit. */
  leftOut: readonly number[];
}

/** The pie's circle: in the middle of what the legend leaves; `null` when nothing is left. */
export function pieRing(spans: readonly Span[], labels: readonly number[] | null, wanted: WantedRing, room: Room): PieRing | null {
  const { margin, labelLine } = PIE;
  const half = { x: room.width / 2 - margin, y: (room.height - 2 * margin - room.legend) / 2 };
  const longest = Math.min(wanted.outer, half.x, half.y);
  if (longest <= 0) return null;
  const limits = spans.flatMap((span, row) => {
    if (!span || !labels) return [];
    const middle = (span.from + span.to) / 2;
    const beside = roomBeside(room.width / 2, labels[row] ?? 0, middle) - labelLine;
    // Too long for the smallest circle too: it is left out, so it makes no other text smaller.
    if (beside < longest / 2) return [];
    return [{ row, most: Math.min(beside, roomBeside(margin + half.y, room.line, middle - 90) - labelLine) }];
  });
  const fit = (kept: typeof limits): number => fitted(longest, kept.map(({ most }) => most));
  const inner = Math.min(wanted.inner, wanted.outer);
  /** The smallest circle whose hole holds the centre. */
  const least = inner > 0 ? ((wanted.leastInner ?? 0) * wanted.outer) / inner : 0;
  // Values give way to the centre only where that makes room for it.
  const crowded = fit(limits) < least && least <= longest;
  const kept = crowded ? limits.filter(({ most }) => most >= least) : limits;
  const outer = fit(kept);
  const leftOut = limits.filter((limit) => !kept.includes(limit)).map(({ row }) => row);
  return { cx: room.width / 2, cy: margin + half.y, outer, inner: (inner * outer) / wanted.outer, leftOut };
}

/** A press on a pie: the slice under it, and none in the hole or outside. */
export function pieTarget(spans: readonly Span[], slices: readonly PieSlice[], ring: Ring, { width, height, legend }: Room): ChartTarget {
  const box = { x0: PIE.margin, y0: PIE.margin, x1: width - PIE.margin, y1: height - PIE.margin - legend };
  return {
    press: box,
    frame: box,
    rowAt: ({ x, y }) => {
      const far = Math.hypot(x - ring.cx, y - ring.cy);
      if (far < ring.inner || far > ring.outer) return null;
      const angle = ((Math.atan2(ring.cy - y, x - ring.cx) * 180) / Math.PI + FULL) % FULL;
      const row = spans.findIndex((span) => span !== null && angle >= span.from && angle <= span.to);
      return row < 0 ? null : row;
    },
    anchorOf: (row) => slices.find((slice) => slice.row === row)?.middle ?? null,
    cursorOf: () => null,
    dotsOf: () => [],
  };
}

// ---- Radar ----------------------------------------------------------------

export interface RadarInput extends Room {
  data: readonly ChartDataPoint[];
  series: readonly ChartSeries[];
  xAxisKey: string;
  margin: { top: number; right: number; bottom: number; left: number };
  /** The type size, in px as drawn. */
  em: number;
  allowDecimals: boolean;
  formatValue: (value: number) => string;
  measure: (text: string) => number;
}

export interface RadarName extends ChartPoint {
  row: number;
  text: string;
  side: Side;
}

export interface RadarTick {
  x: number;
  text: string;
  length: number;
}

export interface RadarLayout extends Circle {
  /** Each row's angle, in degrees; `null` for a row with no name, which is not drawn. */
  angles: Array<number | null>;
  rings: string;
  spokes: string;
  names: RadarName[];
  /** The value axis, drawn to the right of the centre: each text runs down from its place `x`, `length` px long. */
  ticks: RadarTick[];
  shapes: Array<{ index: number; d: string; points: Array<ChartPoint | null> }>;
}

const closed = (points: readonly ChartPoint[]): string => (points.length > 0 ? `M${points.map(place).join('L')}Z` : '');

function rowNames(input: RadarInput): Array<string | null> {
  return input.data.map((row) => {
    const name = row[input.xAxisKey];
    return name === null || name === undefined ? null : String(name);
  });
}

/** From the top, with the clock, every named row the same step from the next. */
export function rowAngles(names: ReadonlyArray<string | null>): Array<number | null> {
  const step = FULL / Math.max(names.filter((name) => name !== null).length, 1);
  let turn = 0;
  return names.map((name) => (name === null ? null : 90 - step * turn++));
}

const EDGE = Math.cos(radians(45)) + 1e-5;

/** How far a name's middle stands from its point: over it at the top, under it at the bottom, level at the sides. */
function nameDrop(degrees: number, em: number): number {
  if (Math.abs(Math.cos(radians(degrees))) > EDGE) return 0;
  return Math.sin(radians(degrees)) > 0 ? -RADAR.aboveEm * em : RADAR.belowEm * em;
}

/**
 * The wanted circle of a radar, or a smaller one that keeps the names beside it in the drawing, and the room each name
 * then has. One at the top or the bottom has the whole width and never makes the circle smaller.
 */
export function radarFit(wanted: number, width: number, names: ReadonlyArray<string | null>, angles: ReadonlyArray<number | null>, measure: (name: string) => number) {
  const named = angles.flatMap((degrees, row) =>
    degrees === null ? [] : [{ name: names[row] ?? '', degrees, isBeside: sideOf(Math.cos(radians(degrees))) !== 'middle' }],
  );
  const beside = named.filter(({ isBeside }) => isBeside);
  const outer = fitted(wanted, beside.map(({ name, degrees }) => roomBeside(width / 2, measure(name), degrees) - RADAR.nameGap));
  const roomOf = (degrees: number): number => width / 2 - Math.abs(Math.cos(radians(degrees))) * (outer + RADAR.nameGap);
  return { outer, rooms: named.map(({ name, degrees, isBeside }) => ({ name, room: isBeside ? roomOf(degrees) : width })) };
}

/** Where each row's name is written about a circle, and how long it is. */
export function radarNames(circle: Circle, names: ReadonlyArray<string | null>, angles: ReadonlyArray<number | null>, em: number, measure: (name: string) => number): Array<RadarName & { length: number }> {
  return angles.flatMap((degrees, row) => {
    if (degrees === null) return [];
    const { x, y } = around(circle, circle.outer + RADAR.nameGap, degrees);
    const text = names[row] ?? '';
    return [{ row, x, y: y + nameDrop(degrees, em), text, side: sideOf(x - circle.cx), length: measure(text) }];
  });
}

/** The web's circle, smaller where a name would leave the box, and higher where one would touch the legend. */
function radarCircle(input: RadarInput, names: ReadonlyArray<string | null>, angles: ReadonlyArray<number | null>): Circle | null {
  const { width, height, margin, legend, line, em } = input;
  const inner = Math.min(width - margin.left - margin.right, height - margin.top - margin.bottom - legend);
  const floor = height - margin.bottom - legend;
  const beyond = RADAR.nameGap + RADAR.belowEm * em + line / 2;
  const longest = Math.min((RADAR.share * inner) / 2, floor / 2 - beyond);
  if (longest < em) return null;
  const { outer } = radarFit(longest, width, names, angles, input.measure);
  return { cx: width / 2, cy: Math.min(height / 2, floor - beyond - outer), outer };
}

/** Which of a radar's values are written. They run across the axis, so a small circle has room for every second one, or for both ends. */
export const tickStep = (outer: number, count: number, em: number): number =>
  [1, 2].find((step) => (step * outer) / (count - 1) >= em) ?? count - 1;

/** Whether a value, running down from the axis, would be written over a name. */
export function touches(tick: RadarTick, axis: number, name: RadarName & { length: number }, em: number): boolean {
  const left = { start: name.x, middle: name.x - name.length / 2, end: name.x - name.length }[name.side];
  const middle = tick.x + RADAR.aboveEm * em;
  const across = middle + em / 2 > left && middle - em / 2 < left + name.length;
  return across && axis + tick.length > name.y - em / 2 && axis < name.y + em / 2;
}

/** Everything of a radar; `null` when there is no named value, or no room to draw one. */
export function radarLayout(input: RadarInput): RadarLayout | null {
  const names = rowNames(input);
  const angles = rowAngles(names);
  const values = input.series.map((series) => input.data.map((row) => numberOf(row[series.dataKey])));
  const reached = values.flat().filter((value) => value !== null);
  const domain = valueDomain(reached, RADAR.valueTicks, input.allowDecimals);
  // Every text is measured even where nothing is drawn, so the count of measures does not depend on the room.
  const ticks = (domain?.ticks ?? []).map((value) => {
    const text = input.formatValue(value);
    return { value, text, length: input.measure(text) };
  });
  const circle = radarCircle(input, names, angles);
  if (!domain || !circle || angles.every((degrees) => degrees === null)) return null;

  const reach = (value: number): number => ((value - domain.min) / (domain.max - domain.min)) * circle.outer;
  const spots = (radius: (row: number) => number): Array<ChartPoint | null> =>
    angles.map((degrees, row) => (degrees === null ? null : around(circle, radius(row), degrees)));
  const drawn = (points: ReadonlyArray<ChartPoint | null>): ChartPoint[] => points.filter((point) => point !== null);
  const centre = place({ x: circle.cx, y: circle.cy });
  const every = tickStep(circle.outer, ticks.length, input.em);
  const written = radarNames(circle, names, angles, input.em, input.measure);

  return {
    ...circle,
    angles,
    rings: ticks.map(({ value }) => closed(drawn(spots(() => reach(value))))).join(''),
    spokes: drawn(spots(() => circle.outer)).map((end) => `M${centre}L${place(end)}`).join(''),
    names: written,
    ticks: ticks
      .filter((_, index) => index % every === 0)
      .map(({ value, text, length }) => ({ x: circle.cx + reach(value), text, length }))
      .filter((tick) => !written.some((name) => touches(tick, circle.cy, name, input.em))),
    shapes: values.map((series, index) => {
      // A row with no value stands at zero, as on the web: a shape has no gaps.
      const points = spots((row) => reach(series[row] ?? 0));
      return { index, d: closed(drawn(points)), points: points.map((point, row) => ((series[row] ?? null) === null ? null : point)) };
    }),
  };
}

/** A press on a radar: the row whose spoke is nearest, anywhere inside the circle. */
export function radarTarget({ cx, cy, outer, angles }: RadarLayout, { width, height, margin, legend }: RadarInput, dotsOf: ChartTarget['dotsOf']): ChartTarget {
  const rowAt = ({ x, y }: ChartPoint): number | null => {
    if (Math.hypot(x - cx, y - cy) > outer) return null;
    const angle = (Math.atan2(cy - y, x - cx) * 180) / Math.PI;
    // The way round to each spoke, the shorter side: 0 is the pressed angle itself.
    const away = angles.map((degrees) => (degrees === null ? null : Math.abs(((((degrees - angle) % FULL) + FULL + FULL / 2) % FULL) - FULL / 2)));
    return nearestRow(away, 0);
  };
  const angleOf = (row: number): number | null => angles[row] ?? null;
  return {
    press: { x0: 0, y0: 0, x1: width, y1: height - margin.bottom - legend },
    frame: { x0: margin.left, y0: margin.top, x1: width - margin.right, y1: height - margin.bottom - legend },
    rowAt,
    anchorOf: (row, { x, y }) => {
      const degrees = angleOf(row);
      return degrees === null ? null : around({ cx, cy }, Math.hypot(x - cx, y - cy), degrees);
    },
    cursorOf: (row) => {
      const degrees = angleOf(row);
      return degrees === null ? null : { d: `M${cx},${cy}L${place(around({ cx, cy }, outer, degrees))}`, filled: false };
    },
    dotsOf,
  };
}

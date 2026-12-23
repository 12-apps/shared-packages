/**
 * THE CURVES AND BARS OF A CARTESIAN CHART, AS SVG PATHS: what recharts draws
 * (d3's `monotoneX` and `linear` curves, its rounded rectangle), rounded to three
 * decimals as it does.
 */

export interface ChartPoint {
  x: number;
  y: number;
}

/** A point of a series at one row; `null` where the row has no value, which breaks the line. */
export type ChartPoints = ReadonlyArray<ChartPoint | null>;

const at = (value: number): string => String(Math.round(value * 1000) / 1000);
const place = (point: ChartPoint): string => `${at(point.x)},${at(point.y)}`;

/** A circle, as two half turns. */
export const circlePath = ({ x, y }: ChartPoint, r: number): string =>
  `M${at(x - r)},${at(y)}a${at(r)},${at(r)} 0 1,0 ${at(r * 2)},0a${at(r)},${at(r)} 0 1,0 ${at(r * -2)},0`;

/** The unbroken runs of a series. */
export function runsOf(points: ChartPoints): ChartPoint[][] {
  const runs: ChartPoint[][] = [[]];
  for (const point of points) {
    if (point) runs[runs.length - 1]?.push(point);
    else runs.push([]);
  }
  return runs.filter((run) => run.length > 0);
}

const slope = (from: ChartPoint, to: ChartPoint): number => (to.y - from.y) / (to.x - from.x);

/** The tangent at each point, held so the curve never overshoots a value (Steffen 1990, as d3 does). */
function tangents(run: readonly ChartPoint[]): number[] {
  const inner = run.map((point, index) => {
    const before = run[index - 1];
    const after = run[index + 1];
    if (!before || !after) return 0;
    const left = slope(before, point);
    const right = slope(point, after);
    const mean = (left * (after.x - point.x) + right * (point.x - before.x)) / (after.x - before.x);
    return (Math.sign(left) + Math.sign(right)) * Math.min(Math.abs(left), Math.abs(right), 0.5 * Math.abs(mean));
  });
  return run.map((point, index) => {
    const before = run[index - 1];
    const after = run[index + 1];
    if (before && after) return inner[index] ?? 0;
    if (after) return (3 * slope(point, after) - (inner[index + 1] ?? 0)) / 2;
    return before ? (3 * slope(before, point) - (inner[index - 1] ?? 0)) / 2 : 0;
  });
}

/** The commands that take the pen from the run's first point to its last. */
function segments(run: readonly ChartPoint[], curved: boolean): string {
  // Two points are a straight line whichever the curve.
  if (!curved || run.length < 3) return run.slice(1).map((point) => `L${place(point)}`).join('');
  const slopes = tangents(run);
  return run
    .slice(1)
    .map((to, index) => {
      const from = run[index] ?? to;
      const third = (to.x - from.x) / 3;
      const leave = { x: from.x + third, y: from.y + third * (slopes[index] ?? 0) };
      const arrive = { x: to.x - third, y: to.y - third * (slopes[index + 1] ?? 0) };
      return `C${place(leave)},${place(arrive)},${place(to)}`;
    })
    .join('');
}

const lineOf = (run: readonly ChartPoint[], curved: boolean): string =>
  run[0] ? `M${place(run[0])}${segments(run, curved)}` : '';

/** A series' line. A value alone between two gaps has no line: its dot is what shows it. */
export function linePath(points: ChartPoints, curved: boolean): string {
  return runsOf(points)
    .filter((run) => run.length > 1)
    .map((run) => lineOf(run, curved))
    .join('');
}

/** The band between a series and the line it stands on (`base`, one point per point). */
export function areaPath(points: ChartPoints, base: ChartPoints, curved: boolean): string {
  const tops = runsOf(points);
  const floors = runsOf(points.map((point, index) => (point ? (base[index] ?? null) : null)));
  return tops
    .map((top, index) => {
      const floor = [...(floors[index] ?? [])].reverse();
      return top.length > 1 && floor[0] ? `${lineOf(top, curved)}L${place(floor[0])}${segments(floor, curved)}Z` : '';
    })
    .join('');
}

/** One bar. `height` is negative for a value below zero, whose rounded corners are then the lower ones. */
export function barPath(x: number, y: number, width: number, height: number, radius: number): string {
  if (radius <= 0) return `M${at(x)},${at(y)}h${at(width)}v${at(height)}h${at(-width)}Z`;
  const down = height >= 0 ? 1 : -1;
  const corner = Math.min(Math.abs(width) / 2, Math.abs(height) / 2, radius);
  const arc = (toX: number, toY: number): string => `A${at(corner)},${at(corner)},0,0,${down > 0 ? 1 : 0},${at(toX)},${at(toY)}`;
  const foot = at(y + height);
  return (
    `M${at(x)},${at(y + down * corner)}${arc(x + corner, y)}L${at(x + width - corner)},${at(y)}` +
    `${arc(x + width, y + down * corner)}L${at(x + width)},${foot}L${at(x)},${foot}Z`
  );
}

/**
 * THE VALUE AXIS'S ROUND TICKS, for a renderer with no recharts.
 *
 * The web chart takes its ticks from recharts; a device has none, so the same
 * rule is written out here ("adaptive" ticks, five of them). The unit test holds
 * it to recharts' own `getNiceTickValues` over a few thousand ranges.
 */

/** Drops the binary noise of a float (0.1 + 0.2), which would push a `ceil` one step up. */
const clean = (value: number): number => Number(value.toPrecision(14));

/** How many digits stand left of the point: 0 for 0.4, -1 for 0.04. */
const digitCount = (value: number): number => (value === 0 ? 1 : Math.floor(clean(Math.log10(Math.abs(value)))) + 1);

function niceStep(rough: number, decimals: boolean, correction: number): number {
  if (rough <= 0) return 0;
  const digits = digitCount(rough);
  const magnitude = 10 ** digits;
  const grain = digits === 1 ? 0.1 : 0.05;
  const step = clean((Math.ceil(clean(rough / magnitude / grain)) + correction) * grain * magnitude);
  return decimals ? step : Math.ceil(step);
}

/** The ticks of a flat series: whole steps around its one value. */
function singleValueTicks(value: number, count: number, decimals: boolean): number[] {
  const half = Math.floor((count - 1) / 2);
  let step = 1;
  let middle = value;
  if (value === 0) middle = half;
  else if (!Number.isInteger(value)) {
    if (decimals && Math.abs(value) < 1) step = 10 ** (digitCount(value) - 1);
    middle = Math.floor(clean(value / step)) * step;
  }
  return Array.from({ length: count }, (_, index) => clean(middle + (index - half) * step));
}

/** `count` evenly spaced round values covering `min` to `max`; zero is one of them when it lies between. */
export function niceTicks(min: number, max: number, count: number, decimals: boolean): number[] {
  if (min === max) return singleValueTicks(min, count, decimals);
  const rough = clean((max - min) / (count - 1));
  if (!Number.isFinite(rough)) return [];
  for (let correction = 0; ; correction += 1) {
    const step = niceStep(rough, decimals, correction);
    const centre = clean((min + max) / 2);
    const middle = min <= 0 && max >= 0 ? 0 : clean(Math.trunc(clean(centre / step)) * step);
    const below = Math.ceil(clean((middle - min) / step));
    const above = Math.ceil(clean((max - middle) / step));
    const missing = count - (below + above + 1);
    if (missing >= 0) {
      const first = max > 0 ? -below : -below - missing;
      return Array.from({ length: count }, (_, index) => clean(middle + (first + index) * step));
    }
  }
}

/** The axis' ends: zero is always inside, and the ticks may reach past the data. */
export function valueDomain(values: readonly number[], count: number, decimals: boolean): { ticks: number[]; min: number; max: number } | null {
  if (values.length === 0) return null;
  const low = values.reduce((least, value) => Math.min(least, value), 0);
  const high = values.reduce((most, value) => Math.max(most, value), -Infinity);
  const ticks = niceTicks(low, high, count, decimals);
  return { ticks, min: Math.min(low, ...ticks), max: Math.max(high, ...ticks) };
}

import type { SliderBaseProps, SliderMark, SliderVariant } from './Slider.base';

/**
 * THE SLIDER'S ARITHMETIC, with no renderer behind it.
 *
 * MUI's `Slider` does all of this inside its own hook on the web, which the
 * native half cannot import. The rules are MUI's: values are sorted, a value
 * snaps to the step counted from `min`, a `null` step snaps to the marks, and a
 * thumb dragged past its neighbour trades places with it unless `disableSwap`.
 */
export interface SliderRules {
  min: number;
  max: number;
  /** `null` restricts the value to {@link SliderRules.stops}. */
  step: number | null;
  shiftStep: number;
  /** The marks' values, ascending. */
  stops: readonly number[];
  disableSwap: boolean;
}

const ascending = (a: number, b: number): number => a - b;

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(min, value), max);

/** Where `value` sits between `min` and `max`, 0 to 100. An empty range sits at the start. */
export const valueToPercent = (value: number, min: number, max: number): number =>
  max > min ? ((clamp(value, min, max) - min) * 100) / (max - min) : 0;

/** The decimals `value` is written with, so 0.1 + 0.2 reads 0.3. */
function decimalsOf(value: number): number {
  const [mantissa = '', exponent = '0'] = value.toExponential().split('e');
  const digits = mantissa.split('.')[1]?.length ?? 0;
  return Math.max(0, digits - Number(exponent));
}

const nearestIndex = (values: readonly number[], target: number): number =>
  values.reduce(
    (best, value, index) =>
      Math.abs(target - value) < Math.abs(target - (values[best] ?? Infinity)) ? index : best,
    0,
  );

/** `raw` on the closest value the slider can hold. */
export function snap(raw: number, { min, max, step, stops }: SliderRules): number {
  if (step) {
    const decimals = Math.max(decimalsOf(step), decimalsOf(min));
    return clamp(Number((Math.round((raw - min) / step) * step + min).toFixed(decimals)), min, max);
  }
  return clamp(stops[nearestIndex(stops, raw)] ?? raw, min, max);
}

/** The value prop as one ascending, in-range value per thumb. */
export function thumbValues(value: number | readonly number[] | undefined, min: number, max: number): number[] {
  const list = typeof value === 'number' || value === undefined ? [value ?? min] : [...value];
  return list.map((one) => clamp(one, min, max)).sort(ascending);
}

/**
 * The thumb a touch at `target` takes: the nearest one. Two thumbs in the same
 * place are told apart by the way the finger goes, so neither can be stuck.
 */
export function thumbAt(values: readonly number[], target: number, direction = 0): number {
  const first = nearestIndex(values, target);
  const held = values[first] ?? target;
  return (direction || target - held) > 0 ? values.lastIndexOf(held) : first;
}

/** `values` with thumb `index` moved to `next`, and where that thumb ended up. */
export function placeThumb(
  values: readonly number[],
  index: number,
  next: number,
  disableSwap: boolean,
): { values: number[]; index: number } {
  const bounded = disableSwap
    ? clamp(next, values[index - 1] ?? -Infinity, values[index + 1] ?? Infinity)
    : next;
  const moved = values.map((value, at) => (at === index ? bounded : value));
  if (disableSwap) return { values: moved, index };
  const sorted = moved.sort(ascending);
  return { values: sorted, index: sorted.indexOf(bounded) };
}

export const sameValues = (a: readonly number[], b: readonly number[]): boolean =>
  a.length === b.length && a.every((value, index) => value === b[index]);

/** `size` (one step) from `value`, or the next mark when the step is `null`. */
export function stepFrom(value: number, direction: 1 | -1, rules: SliderRules, size = rules.step ?? 0): number {
  const { min, max, step, stops } = rules;
  if (step) {
    const moved = value + direction * size;
    const decimals = Math.max(decimalsOf(step), decimalsOf(size), decimalsOf(value));
    return clamp(Number(moved.toFixed(decimals)), min, max);
  }
  const ahead = stops.filter((stop) => (stop - value) * direction > 0);
  return (direction > 0 ? ahead[0] : ahead[ahead.length - 1]) ?? value;
}

const KEY_DIRECTION: Record<string, 1 | -1> = {
  ArrowRight: 1,
  ArrowUp: 1,
  PageUp: 1,
  End: 1,
  ArrowLeft: -1,
  ArrowDown: -1,
  PageDown: -1,
  Home: -1,
};

/** Where a key takes the thumb, or `null` for a key that is not the slider's. */
export function keyTarget(key: string, shift: boolean, value: number, rules: SliderRules): number | null {
  // With marks alone both go one mark at a time, as on the web: a limit may have no mark.
  if (rules.step !== null && key === 'Home') return rules.min;
  if (rules.step !== null && key === 'End') return rules.max;
  const direction = KEY_DIRECTION[key];
  if (direction === undefined) return null;
  const large = shift || key.startsWith('Page');
  return stepFrom(value, direction, rules, large ? rules.shiftStep : undefined);
}

type Marks = Exclude<SliderBaseProps['marks'], boolean | undefined>;

/** `marks` when the caller set it; else what `variant`, `showMarks` and `customMarks` ask for. */
export function marksOf(
  props: Pick<SliderBaseProps, 'marks' | 'showMarks'> & {
    variant: SliderVariant;
    customMarks?: SliderMark[];
  },
  { min, max, step }: Pick<SliderRules, 'min' | 'max' | 'step'>,
): Marks {
  const { variant, showMarks, customMarks } = props;
  const asked = variant === 'marks' || showMarks ? (customMarks ?? variant === 'marks') : false;
  const marks = props.marks ?? asked;
  if (marks === false) return [];
  if (marks !== true) return marks.filter(({ value }) => value >= min && value <= max);
  if (!step || max <= min) return [];
  const decimals = Math.max(decimalsOf(step), decimalsOf(min));
  return Array.from({ length: Math.floor((max - min) / step) + 1 }, (_, index) => ({
    value: Number((min + step * index).toFixed(decimals)),
  }));
}

/** The stretch the track fills, in percent of the rail. */
export function trackSpan(percents: readonly number[]): { start: number; end: number } {
  const end = percents[percents.length - 1] ?? 0;
  return { start: percents.length > 1 ? (percents[0] ?? 0) : 0, end };
}

/** Whether a mark lies on the filled part, as MUI colours it. */
export function isMarkActive(
  value: number,
  values: readonly number[],
  track: SliderBaseProps['track'],
): boolean {
  if (track === false) return values.includes(value);
  const last = values[values.length - 1] ?? value;
  const first = values[0] ?? value;
  const inside = values.length > 1 ? value >= first && value <= last : value <= last;
  if (track !== 'inverted') return inside;
  return values.length > 1 ? value <= first || value >= last : value >= last;
}

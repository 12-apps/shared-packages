import { describe, expect, it } from 'vitest';

import {
  isMarkActive,
  keyTarget,
  marksOf,
  placeThumb,
  snap,
  stepFrom,
  thumbAt,
  thumbValues,
  trackSpan,
  valueToPercent,
  type SliderRules,
} from './Slider.values';

const rules = (over: Partial<SliderRules> = {}): SliderRules => ({
  min: 0, max: 100, step: 1, shiftStep: 10, stops: [], disableSwap: false, ...over,
});

describe('Slider values', () => {
  it('snaps to the step counted from min, without float noise', () => {
    expect(snap(12.4, rules({ min: 3, step: 5 }))).toBe(13);
    expect(snap(0.31, rules({ max: 1, step: 0.1 }))).toBe(0.3);
    expect(snap(0.8, rules({ min: 0.25, max: 2, step: 0.5 }))).toBe(0.75);
    expect(snap(140, rules())).toBe(100);
    expect(snap(-3, rules())).toBe(0);
  });

  it('snaps to the marks alone when the step is null', () => {
    const marked = rules({ step: null, stops: [0, 20, 75] });
    expect(snap(40, marked)).toBe(20);
    expect(snap(60, marked)).toBe(75);
    expect(snap(40, rules({ step: null }))).toBe(40);
  });

  it('reads any value prop as one sorted, in-range value per thumb', () => {
    expect(thumbValues(undefined, 5, 10)).toEqual([5]);
    expect(thumbValues([80, -4], 0, 60)).toEqual([0, 60]);
  });

  it('places a value on the rail, and an empty range at the start', () => {
    expect(valueToPercent(15, 10, 20)).toBe(50);
    expect(valueToPercent(5, 5, 5)).toBe(0);
  });

  it('takes the nearest thumb, and tells two in one place apart by direction', () => {
    expect(thumbAt([20, 80], 30)).toBe(0);
    expect(thumbAt([20, 80], 70)).toBe(1);
    expect(thumbAt([50, 50], 50, 1)).toBe(1);
    expect(thumbAt([50, 50], 50, -1)).toBe(0);
    expect(thumbAt([50, 50], 90)).toBe(1);
    expect(thumbAt([50, 50], 10)).toBe(0);
  });

  it('swaps a thumb dragged past its neighbour, or stops it there with disableSwap', () => {
    expect(placeThumb([20, 40], 0, 60, false)).toEqual({ values: [40, 60], index: 1 });
    expect(placeThumb([20, 40], 0, 60, true)).toEqual({ values: [40, 40], index: 0 });
    expect(placeThumb([0, 40], 1, -5, true)).toEqual({ values: [0, 0], index: 1 });
  });

  it('steps by the step, the shift step, or from mark to mark', () => {
    expect(stepFrom(0.2, 1, rules({ step: 0.1 }))).toBe(0.3);
    expect(stepFrom(98, 1, rules({ step: 5 }))).toBe(100);
    const marked = rules({ step: null, stops: [0, 20, 75] });
    expect(stepFrom(20, 1, marked)).toBe(75);
    expect(stepFrom(20, -1, marked)).toBe(0);
    expect(stepFrom(75, 1, marked)).toBe(75);
  });

  it('answers the web keys and no other', () => {
    expect(keyTarget('ArrowRight', false, 50, rules())).toBe(51);
    expect(keyTarget('ArrowDown', false, 50, rules())).toBe(49);
    expect(keyTarget('ArrowUp', true, 50, rules())).toBe(60);
    expect(keyTarget('PageDown', false, 50, rules())).toBe(40);
    expect(keyTarget('Home', false, 50, rules())).toBe(0);
    expect(keyTarget('End', false, 50, rules())).toBe(100);
    expect(keyTarget('Tab', false, 50, rules())).toBeNull();
  });

  it('takes Home and End one mark at a time when the step is null, never to a limit with no mark', () => {
    const marked = rules({ step: null, stops: [20, 40, 75] });
    const from = (value: number) => [keyTarget('Home', false, value, marked), keyTarget('End', false, value, marked)];
    expect(from(20)).toEqual([20, 40]);
    expect(from(40)).toEqual([20, 75]);
    expect(from(75)).toEqual([40, 75]);
    // Between two marks: the nearest one that way.
    expect(from(50)).toEqual([40, 75]);
    // No mark at all: nowhere to go.
    expect(keyTarget('Home', false, 50, rules({ step: null }))).toBe(50);
  });

  it.each([
    ['the low end, Home', 0, 'Home', { values: [20, 75], index: 0 }],
    ['the low end, End', 0, 'End', { values: [40, 75], index: 0 }],
    ['the high end, Home', 1, 'Home', { values: [20, 40], index: 1 }],
    ['the high end, End', 1, 'End', { values: [20, 75], index: 1 }],
  ] as const)('keeps a range on its marks when the step is null: %s', (_end, index, key, placed) => {
    const range = [20, 75];
    const next = keyTarget(key, false, range[index] ?? NaN, rules({ step: null, stops: [20, 40, 75] }));
    expect(placeThumb(range, index, next ?? NaN, false)).toEqual(placed);
  });

  it('moves a large key by shiftStep, as the web does, also when the step is longer', () => {
    const coarse = rules({ max: 100000, step: 100 });
    expect(placeThumb([7450, 7480], 1, keyTarget('PageDown', false, 7480, coarse) ?? 0, false).values).toEqual([7450, 7470]);
    expect(keyTarget('PageUp', false, 7480, coarse)).toBe(7490);
    expect(keyTarget('ArrowRight', true, 7480, coarse)).toBe(7490);
    expect(keyTarget('ArrowRight', false, 7480, coarse)).toBe(7580);
    expect(keyTarget('PageUp', false, 50, rules({ step: 25 }))).toBe(60);
    expect(keyTarget('PageUp', false, 50, rules({ shiftStep: 0, stops: [50, 80] }))).toBe(50);
  });

  it('draws the marks the web would', () => {
    const range = { min: 0, max: 10, step: 5 };
    const custom = [{ value: 2, label: 'Baixo' }, { value: 99 }];
    expect(marksOf({ variant: 'default' }, range)).toEqual([]);
    expect(marksOf({ variant: 'default', showMarks: true }, range)).toEqual([]);
    expect(marksOf({ variant: 'default', customMarks: custom }, range)).toEqual([]);
    expect(marksOf({ variant: 'marks' }, range).map(({ value }) => value)).toEqual([0, 5, 10]);
    expect(marksOf({ variant: 'default', showMarks: true, customMarks: custom }, range)).toEqual([custom[0]]);
    expect(marksOf({ variant: 'default', marks: true }, range)).toHaveLength(3);
    expect(marksOf({ variant: 'marks', marks: false }, range)).toEqual([]);
    expect(marksOf({ variant: 'marks' }, { ...range, step: null })).toEqual([]);
  });

  it('fills from the start for one thumb, and between the ends for a range', () => {
    expect(trackSpan([30])).toEqual({ start: 0, end: 30 });
    expect(trackSpan([20, 80])).toEqual({ start: 20, end: 80 });
  });

  it('colours the marks the track covers', () => {
    expect(isMarkActive(20, [30], 'normal')).toBe(true);
    expect(isMarkActive(40, [30], 'normal')).toBe(false);
    expect(isMarkActive(10, [20, 80], 'normal')).toBe(false);
    expect(isMarkActive(10, [20, 80], 'inverted')).toBe(true);
    expect(isMarkActive(40, [30], 'inverted')).toBe(true);
    expect(isMarkActive(30, [30], false)).toBe(true);
    expect(isMarkActive(20, [30], false)).toBe(false);
  });
});

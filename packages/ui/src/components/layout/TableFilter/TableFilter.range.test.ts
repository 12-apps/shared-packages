import { describe, expect, it } from 'vitest';

import { isRangeInverted, parseBound, parseTypedBound } from './TableFilter.range';

describe('parseBound', () => {
  it.each([
    ['', undefined], ['   ', undefined], ['-', undefined], ['abc', undefined], ['1,5', undefined],
    ['0', 0], ['12', 12], ['1.', 1], ['1.50', 1.5], ['-3', -3],
  ])('reads %j as %s', (text, bound) => {
    expect(parseBound(text)).toBe(bound);
  });
});

describe('parseTypedBound', () => {
  it.each([['1,5', 1.5], ['1.5', 1.5], ['1,', 1], ['1.234,50', undefined], ['', undefined]])('reads %j as %s', (text, bound) => {
    expect(parseTypedBound(text)).toBe(bound);
  });
});

describe('isRangeInverted', () => {
  it('needs both ends, and the maximum below the minimum', () => {
    expect(isRangeInverted({})).toBe(false);
    expect(isRangeInverted({ min: 5 })).toBe(false);
    expect(isRangeInverted({ max: -1 })).toBe(false);
    expect(isRangeInverted({ min: 5, max: 5 })).toBe(false);
    expect(isRangeInverted({ min: 0, max: -1 })).toBe(true);
    expect(isRangeInverted({ min: 5, max: 0 })).toBe(true);
  });
});

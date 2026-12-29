import { describe, expect, it } from 'vitest';

import { holdFirstColumn, layoutColumns } from './Table.layout';

const laid = (widths: number[], available: number, leading = 0) =>
  holdFirstColumn(layoutColumns(widths.map(width => ({ width })), available, 1, leading), available);

describe('the first column that stays in sight (FUT-9403)', () => {
  it('takes no more than half of what the table shows', () => {
    expect(laid([300, 200, 200], 320)).toEqual({ widths: [160, 200, 200], total: 560, scrolls: true });
  });

  it('keeps a width under the half', () => {
    expect(laid([120, 200, 200], 320)).toEqual({ widths: [120, 200, 200], total: 520, scrolls: true });
  });

  it('takes the room the others leave when that is more, and the table no longer scrolls', () => {
    expect(laid([300, 100], 320)).toEqual({ widths: [220, 100], total: 320, scrolls: false });
    expect(laid([300, 80], 320, 48)).toEqual({ widths: [192, 80], total: 320, scrolls: false });
  });

  it('leaves alone a table that fits, one not measured yet and one with no column', () => {
    expect(laid([300, 100], 400).widths).toEqual([300, 100]);
    expect(laid([300, 100], 0).widths).toEqual([300, 100]);
    expect(laid([], 0).widths).toEqual([]);
  });
});

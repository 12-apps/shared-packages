/**
 * The native DataGrid's `rowKeyOf` (FUT-8608): pure, so it runs in the web
 * suite. A row with no id used to key as its bare index, the same key as a
 * row whose id is that number.
 */
import { describe, expect, it } from 'vitest';

import { rowKeyOf } from './DataGrid.row-key';
import { rowIdOf } from './DataGrid.state';

const idAt = (row: Record<string, unknown>, index: number) => rowIdOf(row, index);
const keysOf = (rows: readonly Record<string, unknown>[]) => rows.map((row, index) => rowKeyOf(idAt, row, index));

describe('DataGrid rowKeyOf', () => {
  it('keys a row with no id apart from a row whose id is its index', () => {
    const rows = [{ id: 1 }, { name: 'no id' }];
    const keys = keysOf(rows);
    expect(keys[0]).toBe('\u0000number-1');
    expect(String(keys[1])).toMatch(/^.row-\d+$/);
    expect(String(keys[1]).startsWith('\u0000row-')).toBe(true);
    expect(rows.map((row, index) => rowIdOf(row, index))).toEqual([1, keys[1]]);
  });

  it('falls back to the caller’s index, not the drawn one, when given', () => {
    const noId = { name: 'no id' };
    expect(rowIdOf(noId, 0, undefined, 4)).toBe('\u0000row-4');
    expect(rowIdOf({ ...noId }, 2, undefined, 4)).toBe(rowIdOf(noId, 0, undefined, 4));
    expect(rowIdOf({ id: 9 }, 0, undefined, 4)).toBe(9);
  });

  it('keeps id 0 as the row’s id and key', () => {
    const rows = [{ id: 5 }, { id: 0 }, { id: 1 }];
    expect(rows.map((row, index) => rowIdOf(row, index))).toEqual([5, 0, 1]);
    expect(new Set(keysOf(rows)).size).toBe(3);
  });

  it('keys the number 1 and the string "1" apart', () => {
    const keys = keysOf([{ id: 1 }, { id: '1' }]);
    expect(keys).toEqual(['\u0000number-1', '1']);
  });

  it('keys by the caller’s getRowId when given', () => {
    const rows = [{ code: 'a' }, { code: 7 }];
    expect(rows.map((row, index) => rowKeyOf((r: { code: string | number }, i: number) => rowIdOf(r, i, (x) => x.code), row, index))).toEqual(['a', '\u0000number-7']);
  });
});

/**
 * The native DataGrid's `rowKeyOf` (FUT-8608): pure, so it runs in the web
 * suite. A row with no id used to key as its bare index, the same key as a
 * row whose id is that number.
 */
import { describe, expect, it } from 'vitest';

import { rowKeyOf } from './DataGrid.row-key';
import { rowIdOf } from './DataGrid.state';

const keysOf = (rows: readonly Record<string, unknown>[]) => rows.map((row, index) => rowKeyOf(row, index));

describe('DataGrid rowKeyOf', () => {
  it('keys a row with no id apart from a row whose id is its index', () => {
    const rows = [{ id: 1 }, { name: 'no id' }];
    const keys = keysOf(rows);
    expect(keys).toEqual(['\u0000number-1', '\u0000row-1']);
    expect(rows.map((row, index) => rowIdOf(row, index))).toEqual([1, '\u0000row-1']);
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
    expect(rows.map((row, index) => rowKeyOf(row, index, r => r.code))).toEqual(['a', '\u0000number-7']);
  });
});

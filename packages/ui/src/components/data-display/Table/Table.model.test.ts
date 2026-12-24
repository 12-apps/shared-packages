/**
 * The Table's row identity (FUT-8608). The rule was `row.id || index`: a row
 * with no id took another row's numeric id, and a falsy id (0, '') was
 * replaced by its index.
 */
import { describe, expect, it } from 'vitest';

import { rowReactKey } from '../../../utils/row-identity';

import { allRowKeys, rowKeyOf, toggleSelection } from './Table.model';

describe('Table rowKeyOf', () => {
  it('gives a row with no id a key no other row has, and selects it alone', () => {
    const noId = { name: 'no id' };
    const rows = [{ id: 1 }, noId];
    const keys = allRowKeys(rows);
    expect(keys[0]).toBe(1);
    expect(String(keys[1])).toMatch(/^.row-\d+$/);
    expect(String(keys[1]).startsWith('\u0000row-')).toBe(true);
    expect(new Set(keys.map(rowReactKey)).size).toBe(2);
    const selected = toggleSelection([], rowKeyOf(noId, 1), true);
    expect(rows.map((row, index) => selected.includes(rowKeyOf(row, index)))).toEqual([false, true]);
  });

  it('keeps a row with no id selected when the caller passes new but equal row objects', () => {
    const rows = [{ name: 'a' }, { name: 'b' }];
    const selected = toggleSelection([], rowKeyOf(rows[1]!, 1), true);
    const fresh = rows.map((row) => ({ ...row }));
    expect(fresh.map((row, index) => selected.includes(rowKeyOf(row, index)))).toEqual([false, true]);
  });

  it('keeps 0 and the empty string as ids', () => {
    expect(allRowKeys([{ id: 5 }, { id: 0 }, { id: 1 }])).toEqual([5, 0, 1]);
    expect(allRowKeys([{ id: '' }, { id: 'a' }])).toEqual(['', 'a']);
  });

  it('keys the number 1 and the string "1" apart, as the selection does', () => {
    const rows = [{ id: 1 }, { id: '1' }];
    const keys = allRowKeys(rows);
    expect(new Set(keys.map(rowReactKey)).size).toBe(2);
    const selected = toggleSelection([], '1', true);
    expect(keys.map(key => selected.includes(key))).toEqual([false, true]);
  });

  it('uses the caller’s extractor when given', () => {
    expect(allRowKeys([{ code: 'x' }, { code: 0 }], row => row.code as string | number)).toEqual(['x', 0]);
  });
});

/**
 * The shared row identity and React key (FUT-8608): a row with no id never
 * takes another row's id, a falsy id stays an id, and the number 1 and the
 * string "1" get apart keys, as the selection keeps them apart.
 */
import { describe, expect, it } from 'vitest';

import { missingRowId, rowIdWithFallback, rowReactKey } from './row-identity';

const idsOf = (rows: readonly unknown[]) => rows.map((row, index) => rowIdWithFallback(row, index));

describe('rowIdWithFallback', () => {
  it('gives a row with no id an id that is not another row’s index', () => {
    const ids = idsOf([{ id: 1 }, { name: 'no id' }]);
    expect(ids[0]).toBe(1);
    expect(String(ids[1])).toMatch(/^.row-\d+$/);
    expect(String(ids[1]).startsWith('\u0000row-')).toBe(true);
    expect(new Set(ids).size).toBe(2);
  });

  it('keeps a row with no id on the same id at any position, as a sort or page moves it', () => {
    const noId = { name: 'no id' };
    const other = { name: 'other' };
    expect(rowIdWithFallback(noId, 0)).toBe(rowIdWithFallback(noId, 7));
    expect(rowIdWithFallback(other, 0)).not.toBe(rowIdWithFallback(noId, 0));
    expect(missingRowId(noId, 3)).toBe(rowIdWithFallback(noId, 0));
  });

  it('falls back to the index for a row that is not an object', () => {
    expect(missingRowId('a', 2)).toBe('\u0000row-index-2');
  });

  it('keeps 0 and the empty string as ids', () => {
    expect(idsOf([{ id: 5 }, { id: 0 }, { id: 1 }])).toEqual([5, 0, 1]);
    expect(idsOf([{ id: '' }, { id: 'a' }])).toEqual(['', 'a']);
  });

  it('treats a null id as missing', () => {
    const row = { id: null };
    expect(idsOf([row, { id: 0 }])).toEqual([missingRowId(row, 0), 0]);
  });

  it('keeps an object id as it is', () => {
    const id = { key: 'a' };
    expect(rowIdWithFallback({ id }, 3)).toBe(id);
  });
});

describe('rowReactKey', () => {
  it('keys the number 1 and the string "1" apart', () => {
    expect(rowReactKey(1)).not.toBe(rowReactKey('1'));
    expect(rowReactKey('1')).toBe('1');
    expect(rowReactKey(1)).toBe('\u0000number-1');
  });

  it('keys a row with no id apart from a row whose id is its index', () => {
    const keys = idsOf([{ id: 1 }, { name: 'no id' }]).map(rowReactKey);
    expect(new Set(keys).size).toBe(2);
  });

  it('keys 0, the empty string and a missing id apart', () => {
    const keys = idsOf([{ id: 0 }, { id: '' }, {}]).map(rowReactKey);
    expect(new Set(keys).size).toBe(3);
  });

  it('gives the same object id the same key, and two objects two keys', () => {
    const a = { key: 'a' };
    const b = { key: 'a' };
    expect(rowReactKey(a)).toBe(rowReactKey(a));
    expect(rowReactKey(a)).not.toBe(rowReactKey(b));
  });

  it('tags any other type with its name', () => {
    expect(rowReactKey(true)).toBe('\u0000boolean-true');
    expect(rowReactKey(BigInt(1))).toBe('\u0000bigint-1');
  });
});

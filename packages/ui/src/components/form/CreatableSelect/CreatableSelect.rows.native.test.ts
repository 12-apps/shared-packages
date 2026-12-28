import { describe, expect, it } from 'vitest';

import { offeredRows, opensList, rowAfter } from './CreatableSelect.rows.native';

const OPTIONS = [
  { value: 'drinks', label: 'Bebidas' },
  { value: 'coffee', label: 'Cafés', depth: 1 },
  { value: 'sweets', label: 'Doces' },
];
const create = (name: string): string => `Criar "${name}"`;
const labels = (typed: string, createLabel?: (name: string) => string): string[] =>
  offeredRows(OPTIONS, typed, createLabel).map((row) => row.label);

describe('offeredRows', () => {
  it('offers every option while nothing is typed', () => {
    expect(labels('', create)).toEqual(['Bebidas', 'Cafés', 'Doces']);
    expect(labels('  ', create)).toEqual(['Bebidas', 'Cafés', 'Doces']);
  });

  it('finds the text anywhere in a label, whatever its case and accents', () => {
    expect(labels('CAFES')).toEqual(['Cafés']);
    expect(labels('océ')).toEqual(['Doces']);
  });

  it('ignores the space a phone keyboard leaves after a suggested word', () => {
    expect(labels('bebidas ', create)).toEqual(['Bebidas']);
  });

  it('offers to create a name no option has, after the options that match', () => {
    expect(labels(' Beb ', create)).toEqual(['Bebidas', 'Criar "Beb"']);
    expect(offeredRows(OPTIONS, ' Beb ', create)[1]).toEqual({ key: ' create:Beb', label: 'Criar "Beb"', depth: 0, creates: 'Beb' });
  });

  it('never offers to create an option that exists, nor without a way to create', () => {
    expect(labels('DOCES', create)).toEqual(['Doces']);
    expect(labels('Lanches')).toEqual([]);
  });

  it('carries the depth of an option to its row', () => {
    expect(offeredRows(OPTIONS, '', undefined).map((row) => row.depth)).toEqual([0, 1, 0]);
  });
});

describe('rowAfter', () => {
  it.each([
    ['ArrowDown', -1, 0],
    ['ArrowDown', 11, 0],
    ['ArrowUp', -1, 11],
    ['ArrowUp', 0, 11],
    ['ArrowUp', 4, 3],
    ['PageDown', 2, 7],
    ['PageDown', 9, 11],
    ['PageUp', 9, 4],
    ['PageUp', 2, 0],
    ['Home', 6, 0],
    ['End', 6, 11],
    ['a', 6, null],
  ])('%s from row %i of 12 goes to %s', (key, from, to) => {
    expect(rowAfter(key, from, 12)).toBe(to);
  });
});

it('opens a closed list by the arrows and the page keys, and leaves Home and End to the caret', () => {
  expect(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'].every(opensList)).toBe(true);
  expect(['Home', 'End', 'a'].some(opensList)).toBe(false);
});

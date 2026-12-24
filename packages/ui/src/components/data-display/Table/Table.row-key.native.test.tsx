/**
 * The native Table's row keys and selection (FUT-8608), drawn plain and as
 * virtual rows (the FlatList path, `virtualScrolling` with a numeric
 * `containerHeight`). A row with no id keyed as its bare index, the key of the
 * row whose id was that number; the number 1 and the string "1" shared a key;
 * and a row with no id must stay selected when its parent passes new but equal
 * row objects (rows mapped inline on every render).
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';

import { Table } from './Table.native';
import type { TableProps } from './Table.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';

type Row = { id?: string | number; name: string };

const columns: TableProps['columns'] = [{ key: 'name', label: 'Nome' }];

/** A fresh set of rows for each test: no id, the id 0, the number 1 and the string "1". */
const makeRows = (): Row[] => [{ name: 'Sem id' }, { id: 0, name: 'Zero' }, { id: 1, name: 'Um' }, { id: '1', name: 'Texto' }];

/** The row element that shows `name`. */
function rowOf(name: string): HTMLElement {
  const row = screen.getByText(name).closest('[data-testid^="table-row-"]');
  if (!row) throw new Error(`no row for ${name}`);
  return row as HTMLElement;
}

const tickedNames = (rows: readonly Row[]) => rows.filter((row) => rowOf(row.name).getAttribute('aria-selected') === 'true').map((row) => row.name);

const LAYOUTS: Array<[string, Partial<TableProps>]> = [
  ['plain', {}],
  ['virtual (FlatList)', { virtualScrolling: true, containerHeight: 400 }],
];

describe.each(LAYOUTS)('native Table, %s — rows with no id, a falsy id or ids of two types (FUT-8608)', (_name, layout) => {
  let errors: MockInstance<typeof console.error>;
  let warnings: MockInstance<typeof console.warn>;
  beforeEach(() => {
    errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    warnings = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    errors.mockRestore();
    warnings.mockRestore();
  });
  const duplicateKeyWarnings = () =>
    [...errors.mock.calls, ...warnings.mock.calls].filter((call) => /same key|duplicate key/i.test(call.map(String).join(' ')));

  const draw = (
    data: Row[],
    selectedRows: (string | number)[],
    onSelectionChange: (next: (string | number)[]) => void = vi.fn(),
  ) => (
    <UiProvider>
      <Table
        emptyText="Nada aqui"
        columns={columns}
        data={data as TableProps['data']}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={onSelectionChange}
        {...layout}
      />
    </UiProvider>
  );

  it('draws every row with no duplicate key', () => {
    const rows = makeRows();
    render(draw(rows, []));
    expect(rows.map((row) => rowOf(row.name))).toHaveLength(4);
    expect(duplicateKeyWarnings()).toEqual([]);
  });

  it('ticks only the row with no id, with one selection', () => {
    const rows = makeRows();
    const onSelectionChange = vi.fn();
    const view = render(draw(rows, [], onSelectionChange));
    fireEvent.click(screen.getByRole('checkbox', { name: 'select row 1' }));
    expect(onSelectionChange).toHaveBeenCalledTimes(1);
    const selected = onSelectionChange.mock.calls[0]![0] as (string | number)[];
    expect(selected).toHaveLength(1);
    expect(String(selected[0])).toMatch(/^.row-\d+$/);
    expect(String(selected[0]).startsWith('\u0000row-')).toBe(true);

    view.rerender(draw(rows, selected));
    expect(tickedNames(rows)).toEqual(['Sem id']);
  });

  it('ticks the id 0 and the string "1" as their own rows, and select-all takes each row once', () => {
    const rows = makeRows();
    const onSelectionChange = vi.fn();
    const view = render(draw(rows, [0], onSelectionChange));
    expect(tickedNames(rows)).toEqual(['Zero']);
    view.rerender(draw(rows, ['1'], onSelectionChange));
    expect(tickedNames(rows)).toEqual(['Texto']);

    view.rerender(draw(rows, [], onSelectionChange));
    fireEvent.click(screen.getByRole('checkbox', { name: 'select all' }));
    const all = onSelectionChange.mock.lastCall![0] as (string | number)[];
    expect(all).toHaveLength(4);
    expect(new Set(all).size).toBe(4);
  });

  it('lets a controlled table with inline-mapped data tick a row with no id, and keep it', () => {
    const rows = makeRows();
    /** A parent that maps its rows into new but equal objects on every render. */
    function Parent() {
      const [selected, setSelected] = useState<(string | number)[]>([]);
      return draw(rows.map((row) => ({ ...row })), selected, setSelected);
    }
    render(<Parent />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'select row 1' }));
    expect(tickedNames(rows)).toEqual(['Sem id']);
    fireEvent.click(screen.getByRole('checkbox', { name: 'select row 2' }));
    expect(tickedNames(rows)).toEqual(['Sem id', 'Zero']);
    expect(duplicateKeyWarnings()).toEqual([]);
  });
});

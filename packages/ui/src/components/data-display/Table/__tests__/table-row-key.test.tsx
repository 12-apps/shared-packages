/**
 * The web Table's row keys and selection (FUT-8608). The rule was
 * `row.id || index`: a row with no id took the key and the selection of the
 * row whose id was its index, a falsy id was replaced by its index, and the
 * number 1 and the string "1" shared a React key. A row with no id must also
 * stay selected when its parent passes new but equal row objects (rows mapped
 * inline on every render), so its fallback is its index in `data`, never the
 * row object.
 */
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';

import { Table } from '../Table';
import type { ColumnConfig } from '../Table.types';

type Row = { id?: string | number; name: string };

const columns: ColumnConfig[] = [{ key: 'name', label: 'Nome' }];

/** A fresh set of rows for each test: no id, the id 0, the number 1 and the string "1". */
const makeRows = (): Row[] => [{ name: 'Sem id' }, { id: 0, name: 'Zero' }, { id: 1, name: 'Um' }, { id: '1', name: 'Texto' }];

function checkboxOf(name: string): HTMLInputElement {
  const row = screen.getByText(name).closest('tr');
  if (!row) throw new Error(`no row for ${name}`);
  return within(row).getByRole('checkbox') as HTMLInputElement;
}

const tickedNames = (rows: readonly Row[]) => rows.filter((row) => checkboxOf(row.name).checked).map((row) => row.name);

describe('Table — rows with no id, a falsy id or ids of two types (FUT-8608)', () => {
  let errors: MockInstance<typeof console.error>;
  beforeEach(() => {
    errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    errors.mockRestore();
  });
  const duplicateKeyWarnings = () => errors.mock.calls.filter((call) => call.map(String).join(' ').includes('same key'));

  const draw = (
    data: Row[],
    selectedRows: (string | number)[],
    onSelectionChange: (next: (string | number)[]) => void = vi.fn(),
  ) => (
    <ThemeProvider theme={createTheme()}>
      <Table
        emptyText="Nenhum dado"
        columns={columns}
        data={data}
        selectable
        sortable={false}
        selectedRows={selectedRows}
        onSelectionChange={onSelectionChange}
      />
    </ThemeProvider>
  );

  it('draws every row with no duplicate key', () => {
    const rows = makeRows();
    render(draw(rows, []));
    expect(rows.map((row) => screen.getByText(row.name))).toHaveLength(4);
    expect(duplicateKeyWarnings()).toEqual([]);
  });

  it('ticks only the row with no id, with one selection', () => {
    const rows = makeRows();
    const onSelectionChange = vi.fn();
    const view = render(draw(rows, [], onSelectionChange));
    fireEvent.click(checkboxOf('Sem id'));
    expect(onSelectionChange).toHaveBeenCalledTimes(1);
    const selected = onSelectionChange.mock.calls[0]![0] as (string | number)[];
    expect(selected).toHaveLength(1);
    expect(String(selected[0])).toMatch(/^.row-\d+$/);
    expect(String(selected[0]).startsWith('\u0000row-')).toBe(true);

    view.rerender(draw(rows, selected));
    expect(tickedNames(rows)).toEqual(['Sem id']);
  });

  it('ticks the id 0 and the string "1" as their own rows', () => {
    const rows = makeRows();
    const view = render(draw(rows, [0]));
    expect(tickedNames(rows)).toEqual(['Zero']);
    view.rerender(draw(rows, ['1']));
    expect(tickedNames(rows)).toEqual(['Texto']);
  });

  it('lets a controlled table with inline-mapped data tick a row with no id, and keep it', () => {
    const rows = makeRows();
    /** A parent that maps its rows into new but equal objects on every render. */
    function Parent() {
      const [selected, setSelected] = useState<(string | number)[]>([]);
      return draw(rows.map((row) => ({ ...row })), selected, setSelected);
    }
    render(<Parent />);
    fireEvent.click(checkboxOf('Sem id'));
    expect(tickedNames(rows)).toEqual(['Sem id']);
    fireEvent.click(checkboxOf('Zero'));
    expect(tickedNames(rows)).toEqual(['Sem id', 'Zero']);
    expect(duplicateKeyWarnings()).toEqual([]);
  });
});

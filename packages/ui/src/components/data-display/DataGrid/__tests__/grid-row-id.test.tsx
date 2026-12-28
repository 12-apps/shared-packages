/**
 * `rowIdOf` — a row's own `id` is its identity, whatever its type (R1-C1).
 *
 * The regression: the shared helper kept `row.id` only when it was a string or
 * a number and fell back to the row's INDEX otherwise. A caller whose ids are
 * objects then had its selection keyed by position, so a sort moved the check
 * onto whichever row landed in that slot. Main has always returned
 * `row.id ?? index`; this file holds it there.
 *
 * FUT-8608: a row with no id keyed and selected as its bare index, the same
 * value as a row whose id is that number, so React warned of twin keys and
 * ticking one row ticked both. The string "1" and the number 1 shared a key.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';

import { PT_BR_DATA_GRID_COPY } from '../../../../pt-BR';
import { DataGrid } from '../DataGrid';
import type { GridColumn } from '../DataGrid.types';

interface Row extends Record<string, unknown> {
  id: { key: string };
  name: string;
}

const columns: GridColumn<Row>[] = [{ id: 'name', header: 'Nome' }];

const rows: Row[] = [
  { id: { key: 'a' }, name: 'Alface' },
  { id: { key: 'b' }, name: 'Beterraba' },
];

function checkboxOf(name: string): HTMLInputElement {
  const row = screen.getByText(name).closest('tr');
  if (!row) throw new Error(`no row for ${name}`);
  return within(row).getByRole('checkbox') as HTMLInputElement;
}

describe('DataGrid — a row with an object id', () => {
  it('keeps a row with an object id selected through a sort', () => {
    render(
      <DataGrid
        emptyText="Nenhum dado por aqui"
        copy={PT_BR_DATA_GRID_COPY}
        data-testid="things-grid"
        rows={rows}
        columns={columns}
        selection={{ mode: 'multi' }}
        sorting={{ mode: 'client' }}
      />,
    );
    fireEvent.click(checkboxOf('Alface'));
    expect(checkboxOf('Alface').checked).toBe(true);

    const sort = screen.getByRole('button', { name: PT_BR_DATA_GRID_COPY.sortBy('Nome') });
    fireEvent.click(sort);
    fireEvent.click(sort);
    const names = screen.getAllByRole('gridcell').map((cell) => cell.textContent).filter((t) => t === 'Alface' || t === 'Beterraba');
    expect(names).toEqual(['Beterraba', 'Alface']);

    expect(checkboxOf('Alface').checked).toBe(true);
    expect(checkboxOf('Beterraba').checked).toBe(false);
  });
});

interface LooseRow extends Record<string, unknown> {
  id?: string | number;
  name: string;
}

const looseColumns: GridColumn<LooseRow>[] = [{ id: 'name', header: 'Nome' }];

describe('DataGrid — rows with no id, a falsy id or ids of two types (FUT-8608)', () => {
  let errors: MockInstance<typeof console.error>;
  beforeEach(() => {
    errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    errors.mockRestore();
  });
  const duplicateKeyWarnings = () => errors.mock.calls.filter((call) => call.map(String).join(' ').includes('same key'));

  const draw = (looseRows: LooseRow[]) =>
    render(
      <DataGrid
        emptyText="Nenhum dado por aqui"
        copy={PT_BR_DATA_GRID_COPY}
        rows={looseRows}
        columns={looseColumns}
        selection={{ mode: 'multi' }}
      />,
    );

  it('ticks only the row with no id, with no duplicate key', () => {
    draw([{ id: 1, name: 'Com id' }, { name: 'Sem id' }]);
    fireEvent.click(checkboxOf('Sem id'));
    expect(checkboxOf('Sem id').checked).toBe(true);
    expect(checkboxOf('Com id').checked).toBe(false);
    expect(duplicateKeyWarnings()).toEqual([]);
  });

  it('keeps id 0 as its own row', () => {
    draw([{ id: 5, name: 'Cinco' }, { id: 0, name: 'Zero' }, { id: 1, name: 'Um' }]);
    fireEvent.click(checkboxOf('Zero'));
    expect(checkboxOf('Zero').checked).toBe(true);
    expect(checkboxOf('Um').checked).toBe(false);
    expect(checkboxOf('Cinco').checked).toBe(false);
    expect(duplicateKeyWarnings()).toEqual([]);
  });

  it('keeps a row with no id ticked and its detail open through a sort', async () => {
    render(
      <DataGrid
        emptyText="Nenhum dado por aqui"
        copy={PT_BR_DATA_GRID_COPY}
        rows={[{ name: 'Banana' }, { name: 'Abacaxi' }, { name: 'Caju' }]}
        columns={looseColumns}
        selection={{ mode: 'multi' }}
        sorting={{ mode: 'client' }}
        expansion={{ render: (row) => <span>Detalhe de {row.name}</span> }}
      />,
    );
    fireEvent.click(checkboxOf('Banana'));
    const bananaRow = screen.getByText('Banana').closest('tr');
    if (!bananaRow) throw new Error('no row for Banana');
    fireEvent.click(within(bananaRow).getByRole('button', { name: PT_BR_DATA_GRID_COPY.expandRow }));
    expect(screen.getByText('Detalhe de Banana')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: PT_BR_DATA_GRID_COPY.sortBy('Nome') }));
    const order = screen
      .getAllByRole('gridcell')
      .map((cell) => cell.textContent)
      .filter((t) => t === 'Banana' || t === 'Abacaxi' || t === 'Caju');
    expect(order).toEqual(['Abacaxi', 'Banana', 'Caju']);

    expect(checkboxOf('Banana').checked).toBe(true);
    expect(checkboxOf('Abacaxi').checked).toBe(false);
    expect(checkboxOf('Caju').checked).toBe(false);
    expect(screen.getByText('Detalhe de Banana')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Detalhe de Abacaxi')).toBeNull());
    expect(duplicateKeyWarnings()).toEqual([]);
  });

  it('keeps a row with no id ticked and its detail open when the parent passes fresh but equal rows', async () => {
    const fruit = [{ name: 'Banana' }, { name: 'Abacaxi' }, { name: 'Caju' }];
    const grid = () => (
      <DataGrid
        emptyText="Nenhum dado por aqui"
        copy={PT_BR_DATA_GRID_COPY}
        rows={fruit.map((row) => ({ ...row }))}
        columns={looseColumns}
        selection={{ mode: 'multi' }}
        sorting={{ mode: 'client' }}
        expansion={{ render: (row) => <span>Detalhe de {row.name}</span> }}
      />
    );
    const view = render(grid());
    fireEvent.click(checkboxOf('Banana'));
    const bananaRow = screen.getByText('Banana').closest('tr');
    if (!bananaRow) throw new Error('no row for Banana');
    fireEvent.click(within(bananaRow).getByRole('button', { name: PT_BR_DATA_GRID_COPY.expandRow }));

    view.rerender(grid());
    expect(screen.getByText('Banana').closest('tr')).toBe(bananaRow);
    expect(checkboxOf('Banana').checked).toBe(true);
    expect(screen.getByText('Detalhe de Banana')).toBeTruthy();

    // Fresh rows again, then the grid's own sort: the row still holds both.
    view.rerender(grid());
    fireEvent.click(screen.getByRole('button', { name: PT_BR_DATA_GRID_COPY.sortBy('Nome') }));
    expect(checkboxOf('Banana').checked).toBe(true);
    expect(checkboxOf('Abacaxi').checked).toBe(false);
    expect(screen.getByText('Detalhe de Banana')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Detalhe de Abacaxi')).toBeNull());
    expect(duplicateKeyWarnings()).toEqual([]);
  });

  it('gives each copy of a row object listed twice its own id and key', () => {
    const blank: LooseRow = { name: 'Vazio' };
    render(
      <DataGrid
        emptyText="Nenhum dado por aqui"
        copy={PT_BR_DATA_GRID_COPY}
        rows={[blank, blank, { name: 'Caju' }]}
        columns={looseColumns}
        selection={{ mode: 'multi' }}
      />,
    );
    const blanks = screen.getAllByText('Vazio').map((cell) => {
      const row = cell.closest('tr');
      if (!row) throw new Error('no row for Vazio');
      return within(row).getByRole('checkbox') as HTMLInputElement;
    });
    fireEvent.click(blanks[0]!);
    expect(blanks.map((box) => box.checked)).toEqual([true, false]);
    expect(duplicateKeyWarnings()).toEqual([]);

    fireEvent.click(blanks[0]!);
    // Select-all takes three ids, so unticking one copy leaves the other ticked.
    fireEvent.click(screen.getByRole('checkbox', { name: PT_BR_DATA_GRID_COPY.selectAllRows }));
    expect([...blanks, checkboxOf('Caju')].map((box) => box.checked)).toEqual([true, true, true]);
    fireEvent.click(blanks[1]!);
    expect([...blanks, checkboxOf('Caju')].map((box) => box.checked)).toEqual([true, false, true]);
  });

  it('selects all of a filtered grid by the caller’s ids of the rows it shows', () => {
    const onChangeSelected = vi.fn();
    render(
      <DataGrid
        emptyText="Nenhum dado por aqui"
        copy={PT_BR_DATA_GRID_COPY}
        rows={[{ name: 'Banana' }, { name: 'Abacaxi' }, { name: 'Caju' }]}
        columns={looseColumns}
        selection={{ mode: 'multi', onChangeSelected }}
        filtering={{ mode: 'client', filters: [{ id: 'name', value: 'caju' }] }}
      />,
    );
    fireEvent.click(screen.getByRole('checkbox', { name: PT_BR_DATA_GRID_COPY.selectAllRows }));
    expect(onChangeSelected).toHaveBeenLastCalledWith(['\u0000row-2']);
  });

  it('keeps the number 1 and the string "1" apart in key and selection', () => {
    draw([{ id: 1, name: 'Número' }, { id: '1', name: 'Texto' }]);
    fireEvent.click(checkboxOf('Texto'));
    expect(checkboxOf('Texto').checked).toBe(true);
    expect(checkboxOf('Número').checked).toBe(false);
    expect(duplicateKeyWarnings()).toEqual([]);
  });
});

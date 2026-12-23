/**
 * `rowIdOf` — a row's own `id` is its identity, whatever its type (R1-C1).
 *
 * The regression: the shared helper kept `row.id` only when it was a string or
 * a number and fell back to the row's INDEX otherwise. A caller whose ids are
 * objects then had its selection keyed by position, so a sort moved the check
 * onto whichever row landed in that slot. Main has always returned
 * `row.id ?? index`; this file holds it there.
 */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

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

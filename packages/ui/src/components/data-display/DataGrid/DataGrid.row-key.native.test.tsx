/**
 * The native DataGrid's row keys (FUT-7813 R2-C1). A row's id stays its
 * selection identity whatever its type, but an object id is no React key:
 * read as a string, every such row became "[object Object]", so React warned
 * of twins and a virtual body could draw a row twice or drop one.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';

import { EN_US_DATA_GRID_COPY } from '../../../en-US.data-display';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

import { DataGrid } from './DataGrid.native';
import { VIRTUALIZATION_THRESHOLD } from './DataGrid.state';
import type { GridColumn } from './DataGrid.types.native';

type KeyOf = (row: unknown, index: number) => string;
const recorded: { keyExtractor?: KeyOf; data?: unknown[] } = {};

vi.mock('react-native', async importOriginal => {
  const actual = await importOriginal<typeof import('react-native')>();
  return {
    ...actual,
    FlatList: React.forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
      if (props.testID === 'datagrid-rows') {
        recorded.keyExtractor = props.keyExtractor as KeyOf;
        recorded.data = props.data as unknown[];
      }
      return React.createElement(actual.FlatList as React.ElementType, { ...props, ref });
    }),
  };
});

let errors: MockInstance<typeof console.error>;
beforeEach(() => {
  errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  errors.mockRestore();
  recorded.keyExtractor = undefined;
  recorded.data = undefined;
});

type Row = { id: { key: string }; name: string };
const columns: GridColumn<Row>[] = [{ id: 'name', header: 'Name', accessor: 'name', enableSort: true }];
const rowsOf = (count: number): Row[] =>
  Array.from({ length: count }, (_, i) => ({ id: { key: `k${i}` }, name: `Item ${String(i).padStart(3, '0')}` }));

const draw = (rows: Row[]) =>
  render(
    <UiProvider theme={createUiTheme()}>
      <DataGrid<Row> rows={rows} columns={columns} emptyText="Nothing" copy={EN_US_DATA_GRID_COPY} sorting={{ mode: 'client' }} />
    </UiProvider>,
  );

const duplicateKeyWarnings = () =>
  errors.mock.calls.filter(call => call.map(String).join(' ').includes('same key'));

/** Each drawn row's name, once per row drawn. */
const drawnNames = () => screen.getAllByRole('row').slice(1).map(row => row.textContent ?? '');

describe('DataGrid (native) — a row with an object id keeps its own key', () => {
  it('draws each row of a plain grid once, with no duplicate key, before and after a sort', () => {
    const rows = rowsOf(4);
    draw(rows);
    expect(drawnNames()).toEqual(rows.map(row => row.name));
    fireEvent.click(screen.getByTestId('datagrid-header-name-sort'));
    fireEvent.click(screen.getByTestId('datagrid-header-name-sort'));
    expect(drawnNames()).toEqual(rows.map(row => row.name).reverse());
    expect(duplicateKeyWarnings()).toEqual([]);
  });

  it('gives every row of a virtual grid its own key and draws each drawn row once', () => {
    const rows = rowsOf(VIRTUALIZATION_THRESHOLD + 20);
    draw(rows);
    const keyOf = recorded.keyExtractor;
    if (!keyOf) throw new Error('the virtual body was never drawn as a FlatList');
    expect(new Set(rows.map((row, index) => keyOf(row, index))).size).toBe(rows.length);
    const names = drawnNames();
    expect(names.length).toBeGreaterThan(1);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual(rows.slice(0, names.length).map(row => row.name));
    expect(duplicateKeyWarnings()).toEqual([]);
  });
});

type LooseRow = { name: string };
const looseColumns: GridColumn<LooseRow>[] = [{ id: 'name', header: 'Name', accessor: 'name', enableSort: true }];
/** A fresh set of rows with no id for each test. */
const makeFruit = (): LooseRow[] => [{ name: 'Banana' }, { name: 'Abacaxi' }, { name: 'Caju' }];

/** The names of the rows drawn as selected. */
const selectedNames = () =>
  screen
    .getAllByTestId(/^datagrid-row-\d+$/)
    .filter(row => row.getAttribute('aria-selected') === 'true')
    .map(row => row.textContent ?? '');

describe('DataGrid (native) — a row with no id keeps its tick (FUT-8608)', () => {
  it('keeps the tick through the grid’s own sort and fresh but equal rows from the parent', () => {
    const fruit = makeFruit();
    const grid = () => (
      <UiProvider theme={createUiTheme()}>
        <DataGrid<LooseRow>
          rows={fruit.map(row => ({ ...row }))}
          columns={looseColumns}
          emptyText="Nothing"
          copy={EN_US_DATA_GRID_COPY}
          sorting={{ mode: 'client' }}
          selection={{ mode: 'multi' }}
        />
      </UiProvider>
    );
    const view = render(grid());
    fireEvent.click(screen.getByTestId('datagrid-row-0-select'));
    expect(selectedNames()).toEqual(['Banana']);

    fireEvent.click(screen.getByTestId('datagrid-header-name-sort'));
    expect(drawnNames()).toEqual(['Abacaxi', 'Banana', 'Caju']);
    expect(selectedNames()).toEqual(['Banana']);

    view.rerender(grid());
    expect(selectedNames()).toEqual(['Banana']);
    expect(duplicateKeyWarnings()).toEqual([]);
  });

  it('gives each copy of a row object listed twice its own id and key', () => {
    const blank: LooseRow = { name: 'Vazio' };
    render(
      <UiProvider theme={createUiTheme()}>
        <DataGrid<LooseRow>
          rows={[blank, blank, { name: 'Caju' }]}
          columns={looseColumns}
          emptyText="Nothing"
          copy={EN_US_DATA_GRID_COPY}
          selection={{ mode: 'multi' }}
        />
      </UiProvider>,
    );
    fireEvent.click(screen.getByTestId('datagrid-row-0-select'));
    expect(selectedNames()).toEqual(['Vazio']);
    expect(duplicateKeyWarnings()).toEqual([]);
    // Select-all takes three ids, so unticking one copy leaves the other ticked.
    fireEvent.click(screen.getByTestId('datagrid-row-0-select'));
    fireEvent.click(screen.getByTestId('datagrid-select-all'));
    fireEvent.click(screen.getByTestId('datagrid-row-1-select'));
    expect(selectedNames()).toEqual(['Vazio', 'Caju']);
  });

  it('selects all of a filtered grid by the caller’s ids of the rows it shows', () => {
    const fruit = makeFruit();
    const onChangeSelected = vi.fn();
    render(
      <UiProvider theme={createUiTheme()}>
        <DataGrid<LooseRow>
          rows={fruit}
          columns={looseColumns}
          emptyText="Nothing"
          copy={EN_US_DATA_GRID_COPY}
          selection={{ mode: 'multi', onChangeSelected }}
          filtering={{ mode: 'client', filters: [{ id: 'name', value: 'caju' }] }}
        />
      </UiProvider>,
    );
    fireEvent.click(screen.getByTestId('datagrid-select-all'));
    expect(onChangeSelected).toHaveBeenLastCalledWith(['\u0000row-2']);
  });

  it('keeps a plain-body row’s node through a sort and fresh but equal rows', () => {
    const fruit = makeFruit();
    const grid = () => (
      <UiProvider theme={createUiTheme()}>
        <DataGrid<LooseRow>
          rows={fruit.map(row => ({ ...row }))}
          columns={looseColumns}
          emptyText="Nothing"
          copy={EN_US_DATA_GRID_COPY}
          sorting={{ mode: 'client' }}
        />
      </UiProvider>
    );
    const view = render(grid());
    const banana = screen.getByTestId('datagrid-row-0');
    expect(banana.textContent).toBe('Banana');
    fireEvent.click(screen.getByTestId('datagrid-header-name-sort'));
    view.rerender(grid());
    expect(drawnNames()).toEqual(['Abacaxi', 'Banana', 'Caju']);
    expect(screen.getByTestId('datagrid-row-1')).toBe(banana);
    expect(duplicateKeyWarnings()).toEqual([]);
  });

  it('keeps a virtual-body row’s key through a sort', () => {
    const rows: LooseRow[] = Array.from({ length: VIRTUALIZATION_THRESHOLD + 20 }, (_, i) => ({
      name: `Item ${String(i).padStart(3, '0')}`,
    }));
    render(
      <UiProvider theme={createUiTheme()}>
        <DataGrid<LooseRow> rows={rows} columns={looseColumns} emptyText="Nothing" copy={EN_US_DATA_GRID_COPY} sorting={{ mode: 'client' }} />
      </UiProvider>,
    );
    const keyNow = (row: LooseRow) => {
      const { keyExtractor, data } = recorded;
      if (!keyExtractor || !data) throw new Error('the virtual body was never drawn as a FlatList');
      return keyExtractor(row, data.indexOf(row));
    };
    const before = rows.map(keyNow);
    expect(new Set(before).size).toBe(rows.length);
    fireEvent.click(screen.getByTestId('datagrid-header-name-sort'));
    fireEvent.click(screen.getByTestId('datagrid-header-name-sort'));
    expect(recorded.data?.[0]).toBe(rows[rows.length - 1]);
    expect(rows.map(keyNow)).toEqual(before);
    expect(duplicateKeyWarnings()).toEqual([]);
  });
});

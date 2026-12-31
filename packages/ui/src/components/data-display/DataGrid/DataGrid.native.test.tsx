/**
 * The native `DataGrid` (FUT-7813): header, rows, sorting, selection,
 * expansion, the pinned row, the placeholders, the column layout that keeps
 * header and body cells aligned, and the virtual body past the threshold.
 * jsdom lays nothing out, so the grid's size is handed to its `onLayout`.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EN_US_DATA_GRID_COPY } from '../../../en-US.data-display';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import { lineOf } from '../../form/Form/Form.inline.native';
import { NO_CONTAINER, withContainer } from '../../layout/Box/box-below';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';

import { fitGridColumns } from './DataGrid.cell.native';
import { layoutGridColumns } from './DataGrid.layout';
import {
  GRID_CONTROL_COLUMN_WIDTH,
  GRID_PINNED_ACCENT_WIDTH,
  GRID_PLACEHOLDER_HEIGHT,
  GRID_ROW_HEIGHT,
  GRID_VIRTUAL_ROWS_IN_VIEW,
} from './DataGrid.metrics';
import { DataGrid } from './DataGrid.native';
import { VIRTUALIZATION_THRESHOLD } from './DataGrid.state';
import type { DataGridProps, GridColumn } from './DataGrid.types.native';

type Layout = (event: { nativeEvent: { layout: { width: number; height: number } } }) => void;
const recorded: { onLayout?: Layout; horizontal?: Record<string, unknown>; rows?: Record<string, unknown> } = {};

vi.mock('react-native', async importOriginal => {
  const actual = await importOriginal<typeof import('react-native')>();
  return {
    ...actual,
    View: React.forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
      if (props.testID === 'datagrid') recorded.onLayout = props.onLayout as Layout;
      return React.createElement(actual.View as React.ElementType, { ...props, ref });
    }),
    ScrollView: React.forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
      if (props.horizontal) recorded.horizontal = props;
      if (props.testID === 'datagrid-rows') recorded.rows = props;
      return React.createElement(actual.ScrollView as React.ElementType, { ...props, ref });
    }),
    FlatList: React.forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
      if (props.testID === 'datagrid-rows') recorded.rows = props;
      return React.createElement(actual.FlatList as React.ElementType, { ...props, ref });
    }),
  };
});

afterEach(() => {
  recorded.onLayout = undefined;
  recorded.horizontal = undefined;
  recorded.rows = undefined;
  vi.unstubAllGlobals();
});

const theme = createUiTheme();
const factor = theme.density.factor;

type Row = { id: string; name: string; qty: number };
const nameColumn: GridColumn<Row> = { id: 'name', header: 'Name', accessor: 'name', enableSort: true };
const qtyColumn: GridColumn<Row> = { id: 'qty', header: 'Qty', accessor: 'qty', type: 'number', width: 80 };
const columns: GridColumn<Row>[] = [nameColumn, qtyColumn];
const rows: Row[] = [
  { id: 'a', name: 'Pastel', qty: 3 },
  { id: 'b', name: 'Coxinha', qty: 1 },
];

const draw = (props: Partial<DataGridProps<Row>> = {}) => {
  const all: DataGridProps<Row> = { rows, columns, emptyText: 'Nothing here', copy: EN_US_DATA_GRID_COPY, ...props };
  const tree = (next: Partial<DataGridProps<Row>> = {}) => (
    <UiProvider theme={theme}>
      <DataGrid<Row> {...all} {...next} />
    </UiProvider>
  );
  const view = render(tree());
  return { rerender: (next: Partial<DataGridProps<Row>>) => view.rerender(tree(next)) };
};

const measure = (width: number, height = 400) =>
  act(() => recorded.onLayout?.({ nativeEvent: { layout: { width, height } } }));

const widthOf = (element: Element): number => Number.parseFloat((element as HTMLElement).style.width);
const textOf = (testID: string): string => screen.getByTestId(testID).textContent ?? '';

describe('native DataGrid', () => {
  it('is a named grid with the web’s data attributes, row count and column count', () => {
    draw({ selection: { mode: 'multi' } });
    const grid = screen.getByTestId('datagrid');
    expect(grid.getAttribute('role')).toBe('grid');
    expect(grid.getAttribute('aria-label')).toBe(EN_US_DATA_GRID_COPY.gridLabel);
    expect(grid.getAttribute('aria-rowcount')).toBe('3');
    expect(grid.getAttribute('aria-colcount')).toBe('3');
    expect(grid.getAttribute('data-ui')).toBe('datagrid');
    expect(grid.getAttribute('data-density')).toBe('comfortable');
    expect(grid.getAttribute('data-sticky-header')).toBe('true');
  });

  it('takes the caller’s ariaLabel and data-testid', () => {
    draw({ ariaLabel: 'Pedidos', 'data-testid': 'orders' });
    expect(screen.getByTestId('orders').getAttribute('aria-label')).toBe('Pedidos');
  });

  it('draws a header cell per column and a row per datum, with the values as text', () => {
    draw();
    expect(textOf('datagrid-header-name')).toBe('Name');
    expect(textOf('datagrid-cell-0-name')).toBe('Pastel');
    expect(textOf('datagrid-cell-1-qty')).toBe('1');
    expect(screen.getByTestId('datagrid-row-0').getAttribute('role')).toBe('row');
  });

  it('draws a cell through the column’s cell and headerCell, a string inside a Text', () => {
    draw({
      columns: [{ id: 'name', header: 'Name', accessor: 'name', headerCell: () => 'Nome', cell: ({ value }) => `> ${String(value)}` }],
    });
    expect(textOf('datagrid-header-name')).toBe('Nome');
    expect(textOf('datagrid-cell-0-name')).toBe('> Pastel');
  });

  it('sorts: a sortable header is a named button that sorts asc, then desc, with aria-sort', () => {
    draw({ sorting: { mode: 'client' } });
    const header = screen.getByTestId('datagrid-header-name');
    expect(header.getAttribute('aria-sort')).toBe('none');
    const button = screen.getByTestId('datagrid-header-name-sort');
    expect(button.getAttribute('aria-label')).toBe(`${EN_US_DATA_GRID_COPY.sortBy('Name')}, ${EN_US_DATA_GRID_COPY.notSorted}`);
    fireEvent.click(button);
    expect(screen.getByTestId('datagrid-header-name').getAttribute('aria-sort')).toBe('ascending');
    expect(textOf('datagrid-cell-0-name')).toBe('Coxinha');
    fireEvent.click(screen.getByTestId('datagrid-header-name-sort'));
    expect(screen.getByTestId('datagrid-header-name').getAttribute('aria-sort')).toBe('descending');
    expect(textOf('datagrid-cell-0-name')).toBe('Pastel');
    expect(screen.queryByTestId('datagrid-header-qty-sort')).toBeTruthy();
  });

  it('offers no sort button without a sorting mode, or on a column that opts out', () => {
    const { rerender } = draw();
    expect(screen.queryAllByTestId('datagrid-header-name-sort')).toHaveLength(0);
    rerender({ sorting: { mode: 'client' }, columns: [{ ...nameColumn, enableSort: false }, qtyColumn] });
    expect(screen.queryAllByTestId('datagrid-header-name-sort')).toHaveLength(0);
    expect(screen.getByTestId('datagrid-header-qty-sort')).toBeTruthy();
  });

  it('selects one row, and all rows, through named checkboxes', () => {
    const onChangeSelected = vi.fn();
    const { rerender } = draw({ selection: { mode: 'multi' } });
    const box = screen.getByTestId('datagrid-row-1-select');
    expect(box.getAttribute('aria-label')).toBe(EN_US_DATA_GRID_COPY.selectRow(2));
    fireEvent.click(box);
    expect(screen.getByTestId('datagrid-row-1').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByTestId('datagrid-row-1').getAttribute('data-selected')).toBe('true');
    rerender({ selection: { mode: 'multi', onChangeSelected } });
    fireEvent.click(screen.getByTestId('datagrid-select-all'));
    expect(onChangeSelected).toHaveBeenLastCalledWith(['a', 'b']);
  });

  it('expands a row into its detail through a named toggle, and offers none where the row has no detail', () => {
    draw({
      expansion: { render: row => `Detail of ${row.name}`, isRowExpandable: row => row.id === 'a' },
    });
    const toggle = screen.getByTestId('datagrid-row-0-expand');
    expect(toggle.getAttribute('aria-label')).toBe(EN_US_DATA_GRID_COPY.expandRow);
    expect(screen.queryAllByTestId('datagrid-row-1-expand')).toHaveLength(0);
    fireEvent.click(toggle);
    expect(textOf('datagrid-row-0-detail')).toBe('Detail of Pastel');
    expect(screen.getByTestId('datagrid-row-0-expand').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('datagrid-row-0-expand').getAttribute('aria-label')).toBe(EN_US_DATA_GRID_COPY.collapseRow);
  });

  it('pins a row first, with its accent and its spoken label, whatever the sort', () => {
    draw({ pinnedRowId: 'b', pinnedRowLabel: 'Saved just now', sorting: { defaultSortBy: [{ id: 'name', dir: 'desc' }] } });
    expect(textOf('datagrid-cell-0-name')).toContain('Coxinha');
    expect(screen.getByTestId('datagrid-row-0').getAttribute('data-pinned')).toBe('true');
    expect(textOf('datagrid-row-0-pinned-label')).toBe('Saved just now');
    expect(widthOf(screen.getByTestId('datagrid-row-0-pinned-accent'))).toBeCloseTo(GRID_PINNED_ACCENT_WIDTH * factor);
    expect(screen.queryAllByTestId('datagrid-row-1-pinned-accent')).toHaveLength(0);
  });

  it('reports a cell press with its row', () => {
    const onCellClick = vi.fn();
    draw({ columns: [{ ...nameColumn, onCellClick }, qtyColumn] });
    fireEvent.click(screen.getByTestId('datagrid-cell-1-name'));
    expect(onCellClick).toHaveBeenCalledWith(rows[1]);
  });

  it('shows the loading, error and empty placeholders, each a named grid', () => {
    const { rerender } = draw({ loading: true });
    expect(screen.getByTestId('datagrid').getAttribute('data-loading')).toBe('true');
    expect(screen.getByTestId('datagrid-progress')).toBeTruthy();
    rerender({ loading: false, error: 'Could not load' });
    expect(screen.getByTestId('datagrid').textContent).toBe('Could not load');
    rerender({ loading: false, rows: [] });
    expect(screen.getByTestId('datagrid').textContent).toBe('Nothing here');
    rerender({ loading: false, rows: [], emptyState: 'Nada ainda' });
    expect(screen.getByTestId('datagrid').textContent).toBe('Nada ainda');
    expect(screen.getByTestId('datagrid').getAttribute('aria-label')).toBe(EN_US_DATA_GRID_COPY.gridLabel);
  });

  it('grows with a tall empty state, and never draws under its least height', () => {
    draw({ rows: [], emptyState: 'Nada ainda' });
    const { style } = screen.getByTestId('datagrid');
    expect(Number.parseFloat(style.minHeight)).toBeCloseTo(GRID_PLACEHOLDER_HEIGHT * factor);
    expect(style.height).toBe('');
  });

  it('draws header and body cells of a column at the same width, after the control columns', () => {
    draw({ selection: { mode: 'multi' }, expansion: { render: () => null } });
    measure(400);
    const header = screen.getByTestId('datagrid-header');
    const row = screen.getByTestId('datagrid-row-0');
    const headerWidths = Array.from(header.children).map(widthOf);
    const rowWidths = Array.from(row.children).map(widthOf);
    expect(rowWidths).toEqual(headerWidths);
    expect(headerWidths[0]).toBeCloseTo(GRID_CONTROL_COLUMN_WIDTH * factor);
    expect(headerWidths[3]).toBeCloseTo(80 * factor);
    expect(headerWidths.reduce((sum, width) => sum + width, 0)).toBeCloseTo(400);
    expect(recorded.horizontal?.scrollEnabled).toBe(false);
  });

  it('scrolls sideways when the columns need more than the screen', () => {
    draw({ columns: [...columns, { id: 'note', header: 'Note', width: 600 }] });
    measure(320);
    expect(recorded.horizontal?.scrollEnabled).toBe(true);
  });

  it('keeps the header in place over scrolling rows unless stickyHeader is false', () => {
    const { rerender } = draw();
    expect(recorded.rows?.stickyHeaderIndices).toEqual([0]);
    rerender({ stickyHeader: false });
    expect(recorded.rows?.stickyHeaderIndices).toBeUndefined();
  });

  it('sizes rows by density, through the theme’s scale once', () => {
    const { rerender } = draw();
    expect(screen.getByTestId('datagrid-row-0').style.minHeight).toBe(`${GRID_ROW_HEIGHT * factor}px`);
    rerender({ density: 'spacious' });
    expect(Number.parseFloat(screen.getByTestId('datagrid-row-0').style.minHeight)).toBeGreaterThan(GRID_ROW_HEIGHT * factor);
  });

  it('virtualizes past the threshold: a FlatList at one fixed pitch, numbers never clamped', () => {
    const many = Array.from({ length: VIRTUALIZATION_THRESHOLD + 50 }, (_, i) => ({ id: `r${i}`, name: `Item ${i}`, qty: 1000 + i }));
    draw({ rows: many });
    const pitch = GRID_ROW_HEIGHT * factor;
    const list = recorded.rows ?? {};
    const getItemLayout = list.getItemLayout as (data: unknown, index: number) => { length: number; offset: number };
    expect(getItemLayout(null, 3)).toEqual({ length: pitch, offset: pitch * 3, index: 3 });
    expect(list.initialNumToRender).toBeLessThan(many.length);
    expect(screen.getAllByRole('row').length).toBeLessThan(many.length);
    const row = screen.getByTestId('datagrid-row-0');
    expect(row.style.height).toBe(`${pitch}px`);
    expect(within(screen.getByTestId('datagrid-cell-0-qty')).getByText('1000')).toBeTruthy();
    expect(screen.getByTestId('datagrid').getAttribute('data-virtual-rows')).toBe('true');
    expect(GRID_VIRTUAL_ROWS_IN_VIEW).toBeGreaterThan(0);
  });

  it('draws every row when virtualizeRows is false', () => {
    const many = Array.from({ length: VIRTUALIZATION_THRESHOLD + 5 }, (_, i) => ({ id: `r${i}`, name: `Item ${i}`, qty: i }));
    draw({ rows: many, virtualizeRows: false });
    expect(screen.getByTestId(`datagrid-row-${many.length - 1}`)).toBeTruthy();
  });

  it('takes a line of its own in a form, never sharing one', () => {
    expect(lineOf(<DataGrid<Row> rows={rows} columns={columns} emptyText="x" copy={EN_US_DATA_GRID_COPY} />)).toBe('line');
  });
});

describe('layoutGridColumns', () => {
  it('reads a fraction as a percent, px as design px, and holds a column to its maxWidth', () => {
    const laid = layoutGridColumns(
      [{ id: 'a', header: 'A', width: 0.5 }, { id: 'b', header: 'B', width: '100px' }, { id: 'c', header: 'C', maxWidth: 90 }],
      1000,
      1,
      0,
    );
    expect(laid.widths[0]).toBeCloseTo(500);
    expect(laid.widths[1]).toBeCloseTo(100);
    expect(laid.widths[2]).toBeCloseTo(90);
    expect(laid.total).toBeCloseTo(690);
    expect(laid.scrolls).toBe(false);
  });
});

describe('widthFrom', () => {
  const shared: GridColumn<Row> = { ...nameColumn, width: 200, widthFrom: { from: 'px(800)', container: 'page', size: '30%' } };

  it('gives a column its other size from the container width it names', () => {
    const at = (container: string, width: number): number | undefined =>
      layoutGridColumns([shared, { ...qtyColumn, width: 100 }], 1000, 1, 0, [], withContainer(NO_CONTAINER, container, width)).widths[0];
    expect([at('page', 799), at('page', 800), at('other', 900)]).toEqual([200, 300, 200]);
    expect(layoutGridColumns([shared], 1000, 1, 0).widths[0]).toBe(200);
  });

  it.each<[NonNullable<GridColumn<Row>['type']>, number | string, number]>([
    ['currency', 40, 1000],
    ['number', 40, 1000],
    ['currency', '8%', 500],
    ['number', '8%', 500],
  ])('never cuts a digit: a %s column at %s is as wide as a plain column of that width', (type, size, available) => {
    const page = withContainer(NO_CONTAINER, 'page', 800);
    const amounts: Row[] = [{ id: 'a', name: 'Pastel', qty: 1234 }];
    const laid = (column: Partial<GridColumn<Row>>): number | undefined => {
      const drawn: GridColumn<Row>[] = [{ id: 'qty', header: 'Qty', accessor: 'qty', type, ...column }, nameColumn];
      const fitted = fitGridColumns(drawn, amounts, 'normal', 1, undefined, page);
      return layoutGridColumns(drawn, available, 1, 0, fitted, page).widths[0];
    };
    const plain = laid({ width: size });
    expect(plain).toBeGreaterThan(40);
    expect(laid({ widthFrom: { from: 'px(800)', container: 'page', size } })).toBe(plain);
    // Under that width the column is its own again.
    expect(laid({ width: 300, widthFrom: { from: 'px(801)', container: 'page', size } })).toBe(300);
  });

  it.each([
    ['normal text', 1],
    ['double text', 2],
  ])("keeps a column's room for its characters at %s", (_name, scale) => {
    const laid = (column: Partial<GridColumn<Row>>): number | undefined => {
      const drawn: GridColumn<Row>[] = [{ ...nameColumn, ...column }, nameColumn];
      return layoutGridColumns(drawn, 200, 1, 0, fitGridColumns(drawn, rows, 'normal', scale)).widths[0];
    };
    // 16 characters of 14 px type at 0.6 em, and 16 px of padding on each side.
    const room = Math.ceil(16 * 0.6 * 14 * scale + 32);
    expect(laid({ minChars: 16 })).toBe(room);
    expect(laid({ minChars: 16, width: 40, maxWidth: 60 })).toBe(room);
    expect(laid({ minChars: 16, minWidth: 900 })).toBe(900);
    // Unset, the column is as wide as ever at any text size.
    expect(laid({})).toBe(100);
  });

  it('is drawn so, header and cell, as the measured container grows', async () => {
    const amounts: Row[] = [{ id: 'a', name: 'Pastel', qty: 1234 }];
    const narrowing: GridColumn<Row> = { ...qtyColumn, width: undefined, widthFrom: { from: 'px(800)', container: 'page', size: 30 } };
    const layout: { notify?: ResizeObserverCallback } = {};
    class LayoutObserver {
      constructor(notify: ResizeObserverCallback) {
        layout.notify = notify;
      }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }
    vi.stubGlobal('ResizeObserver', LayoutObserver);
    render(
      <UiProvider theme={theme}>
        <Box testID="page" container="page">
          <DataGrid<Row> rows={amounts} columns={[shared, narrowing]} emptyText="Nothing here" copy={EN_US_DATA_GRID_COPY} />
        </Box>
      </UiProvider>,
    );
    measure(1000);
    const drawn = (): number[] => ['datagrid-header-name', 'datagrid-cell-0-name'].map((id) => widthOf(screen.getByTestId(id)));
    expect(drawn()).toEqual([200 * factor, 200 * factor]);
    const page = screen.getByTestId('page');
    Object.defineProperty(page, 'offsetWidth', { configurable: true, value: 1000 });
    Object.defineProperty(page, 'offsetHeight', { configurable: true, value: 400 });
    act(() => {
      layout.notify?.([{ target: page } as unknown as ResizeObserverEntry], {} as ResizeObserver);
    });
    await waitFor(() => expect(drawn()).toEqual([300, 300]));
    // The amount column narrows with it, and never under its digits.
    const amount = widthOf(screen.getByTestId('datagrid-cell-0-qty'));
    expect(amount).toBeLessThan(80 * factor);
    expect(amount).toBeGreaterThan(30 * factor);
  });
});

describe('a DataGrid with no rows to show, in a box that says what its words look like', () => {
  it.each<[string, Partial<DataGridProps>]>([
    ['the empty text', { rows: [] }],
    ['the error', { rows: [], error: 'Falhou' }],
    ['a Text as the error', { rows: [], error: <Text>Falhou</Text> }],
    ['a Text as the empty state', { rows: [], emptyState: <Text>Nada</Text> }],
  ])('keeps %s as it is', (_name, props) => {
    const drawn = (said: boolean): string => {
      cleanup();
      return render(
        <UiProvider>
          <Box text={said ? { align: 'end', color: 'success', ink: 'onTint', noWrap: true } : undefined}>
            <DataGrid copy={EN_US_DATA_GRID_COPY} columns={[{ id: 'name', header: 'Nome' }]} rows={[]} emptyText="Nada" {...props} />
          </Box>
        </UiProvider>,
      ).container.innerHTML;
    };
    expect(drawn(true)).toBe(drawn(false));
  });
});

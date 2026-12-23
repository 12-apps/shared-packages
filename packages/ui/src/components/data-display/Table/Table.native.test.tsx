/**
 * The native `Table` (FUT-7903, part A): header, rows, sorting, selection,
 * the loading and empty states, and the column layout that keeps header and
 * body cells aligned. jsdom lays nothing out, so the outer view's width is
 * handed to the `onLayout` it was drawn with.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { scrollerHeight, Table } from './Table.native';
import type { TableProps } from './Table.types.native';
import { layoutColumns } from './Table.layout';
import { TABLE_CHECKBOX_COLUMN_WIDTH, TABLE_COLUMN_MIN_WIDTH } from './Table.metrics';
import { lineOf } from '../../form/Form/Form.inline.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

type Layout = (event: { nativeEvent: { layout: { width: number; height: number } } }) => void;
const recorded: { onLayout?: Layout; horizontal?: Record<string, unknown>; rows?: Record<string, unknown> } = {};

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return {
    ...actual,
    View: React.forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
      if (props.testID === 'table') recorded.onLayout = props.onLayout as Layout;
      return React.createElement(actual.View as React.ElementType, { ...props, ref });
    }),
    ScrollView: React.forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
      if (props.horizontal) recorded.horizontal = props;
      if (props.testID === 'table-rows') recorded.rows = props;
      return React.createElement(actual.ScrollView as React.ElementType, { ...props, ref });
    }),
  };
});

afterEach(() => {
  recorded.onLayout = undefined;
  recorded.horizontal = undefined;
  recorded.rows = undefined;
  vi.restoreAllMocks();
});

const theme = createUiTheme();
const factor = theme.density.factor;

const columns: TableProps['columns'] = [
  { key: 'name', label: 'Name', sortable: true },
  { key: 'qty', label: 'Qty', width: 80, align: 'right' },
];
const data = [
  { id: 'a', name: 'Coxinha', qty: 3 },
  { id: 'b', name: 'Pastel', qty: 1 },
];

const draw = (props: Partial<TableProps> = {}) => {
  const all: TableProps = { emptyText: 'Nothing here', columns, data, ...props };
  const view = render(
    <UiProvider theme={theme}>
      <Table {...all} />
    </UiProvider>,
  );
  const rerender = (next: Partial<TableProps>) =>
    view.rerender(
      <UiProvider theme={theme}>
        <Table {...all} {...next} />
      </UiProvider>,
    );
  return { rerender };
};

const measure = (width: number) =>
  act(() => recorded.onLayout?.({ nativeEvent: { layout: { width, height: 300 } } }));

const widthOf = (element: Element): number => Number.parseFloat((element as HTMLElement).style.width);

describe('native Table', () => {
  it('draws a header cell per column and a row per datum, with the values as text', () => {
    draw();
    expect(screen.getByTestId('table-header-name').textContent).toBe('Name');
    expect(screen.getByTestId('table-header-qty').textContent).toBe('Qty');
    expect(screen.getByTestId('table-row-0').textContent).toBe('Coxinha3');
    expect(screen.getByTestId('table-row-1').textContent).toBe('Pastel1');
  });

  it('draws a cell through the column render, then renderCell, and a row through renderRow', async () => {
    const { rerender } = draw({
      columns: [{ key: 'name', label: 'Name', render: (value) => `<${String(value)}>` }],
    });
    expect(screen.getByTestId('table-row-0').textContent).toBe('<Coxinha>');
    rerender({ renderCell: (value, column, _row, index) => `${column.key}:${String(value)}:${index}` });
    expect(screen.getByTestId('table-row-1').textContent).toBe('name:Pastel:1');
    rerender({ renderRow: (row, index) => <span data-testid={`custom-${index}`}>{String(row.name)}</span> });
    expect(screen.getByTestId('custom-0').textContent).toBe('Coxinha');
    await waitFor(() => expect(screen.queryByTestId('table-row-0')).toBeNull());
  });

  it('puts a string or number from render, renderCell, renderRow and the state components inside a Text, never bare in a View', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { rerender } = draw({
      columns: [
        { key: 'name', label: 'Name', render: (value) => `<${String(value)}>` },
        { key: 'qty', label: 'Qty', render: (value) => Number(value) * 2 },
      ],
    });
    expect(screen.getByText('<Coxinha>').tagName).toBe(screen.getByText('Name').tagName);
    expect(screen.getByText('<Coxinha>').getAttribute('dir')).toBe('auto');
    expect(screen.getByText('6').getAttribute('dir')).toBe('auto');
    rerender({ renderCell: (value) => ['R$ ', Number(value)] as unknown as React.ReactNode });
    expect(screen.getAllByText('R$ 3')[0]?.getAttribute('dir')).toBe('auto');
    rerender({ renderRow: (row) => String(row.name) });
    expect(screen.getByText('Pastel').getAttribute('dir')).toBe('auto');
    rerender({ renderRow: undefined, loading: true, loadingComponent: 'Carregando' });
    expect(screen.getByText('Carregando').getAttribute('dir')).toBe('auto');
    rerender({ loading: false, data: [], emptyStateComponent: 'Sem itens' });
    expect(screen.getByText('Sem itens').getAttribute('dir')).toBe('auto');
    expect(errors.mock.calls.flat().join(' ')).not.toMatch(/text node/i);
  });

  it('keeps the header in place over scrolling rows only with stickyHeader, at the containerHeight given', () => {
    const { rerender } = draw({ containerHeight: 200 });
    expect(recorded.rows?.stickyHeaderIndices).toBeUndefined();
    expect((recorded.rows?.style as { height?: unknown }).height).toBe(200 * factor);
    rerender({ containerHeight: '50%', stickyHeader: true });
    expect(recorded.rows?.stickyHeaderIndices).toEqual([0]);
    expect((recorded.rows?.style as { height?: unknown }).height).toBe('50%');
  });

  it('draws no vertical scroller without containerHeight', () => {
    draw({ stickyHeader: true });
    expect(recorded.rows).toBeUndefined();
    expect(screen.getByTestId('table-row-0')).toBeTruthy();
  });

  it('takes the caller’s style and prefixes every part with its testID', () => {
    draw({ testID: 'orders', style: { marginTop: 7 } });
    expect((screen.getByTestId('orders') as HTMLElement).style.marginTop).toBe('7px');
    expect(screen.getByTestId('orders-header')).toBeTruthy();
    expect(screen.getByTestId('orders-row-1')).toBeTruthy();
  });

  it('sizes rows by density', () => {
    const { rerender } = draw({ density: 'compact' });
    const minHeight = () => Number.parseFloat((screen.getByTestId('table-row-0') as HTMLElement).style.minHeight);
    expect(minHeight()).toBe(36 * factor);
    rerender({ density: 'normal' });
    expect(minHeight()).toBe(52 * factor);
    rerender({ density: 'comfortable' });
    expect(minHeight()).toBe(68 * factor);
  });

  it('names its controls with the caller’s labels', () => {
    draw({
      sortable: true,
      selectable: true,
      labels: { sortBy: (header) => `Ordenar por ${header}`, selectRow: (n) => `selecionar linha ${n}`, selectAllRows: 'selecionar todas' },
    });
    expect(screen.getByRole('button', { name: 'Ordenar por Name' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'selecionar linha 2' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'selecionar todas' })).toBeTruthy();
  });

  it('sorts: a sortable header is a named button that starts at asc and flips the sorted column', () => {
    const onSortChange = vi.fn();
    const { rerender } = draw({ sortable: true, onSortChange });
    const button = screen.getByRole('button', { name: 'Sort by Name' });
    fireEvent.click(button);
    expect(onSortChange).toHaveBeenLastCalledWith('name', 'asc');
    expect(screen.queryByRole('button', { name: 'Sort by Qty' })).not.toBeNull();

    rerender({ sortConfig: { key: 'name', direction: 'asc' } });
    expect(screen.getByTestId('table-header-name-sort-asc')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sort by Name' }));
    expect(onSortChange).toHaveBeenLastCalledWith('name', 'desc');

    rerender({ sortConfig: { key: 'name', direction: 'desc' } });
    expect(screen.getByTestId('table-header-name-sort-desc')).toBeTruthy();
  });

  it('does not sort when the table is not sortable or the column opts out', async () => {
    const { rerender } = draw({ sortable: false, onSortChange: vi.fn() });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Sort by Name' })).toBeNull());
    rerender({ sortable: true, columns: [{ key: 'name', label: 'Name', sortable: false }] });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Sort by Name' })).toBeNull());
  });

  it('selects one row, and all rows, through named checkboxes', () => {
    const onSelectionChange = vi.fn();
    const { rerender } = draw({ selectable: true, onSelectionChange });
    fireEvent.click(screen.getByRole('checkbox', { name: 'select row 2' }));
    expect(onSelectionChange).toHaveBeenLastCalledWith(['b']);
    fireEvent.click(screen.getByRole('checkbox', { name: 'select all' }));
    expect(onSelectionChange).toHaveBeenLastCalledWith(['a', 'b']);

    rerender({ selectedRows: ['a'] });
    expect(screen.getByRole('checkbox', { name: 'select all' }).getAttribute('aria-checked')).toBe('mixed');
    expect(screen.getByTestId('table-row-0').getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('checkbox', { name: 'select row 1' }));
    expect(onSelectionChange).toHaveBeenLastCalledWith([]);

    rerender({ selectedRows: ['a', 'b'] });
    expect(screen.getByRole('checkbox', { name: 'select all' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('checkbox', { name: 'select all' }));
    expect(onSelectionChange).toHaveBeenLastCalledWith([]);
  });

  it('keys rows by rowKeyExtractor when given', () => {
    const onSelectionChange = vi.fn();
    draw({ selectable: true, onSelectionChange, rowKeyExtractor: (row) => `k-${String(row.name)}` });
    fireEvent.click(screen.getByRole('checkbox', { name: 'select all' }));
    expect(onSelectionChange).toHaveBeenLastCalledWith(['k-Coxinha', 'k-Pastel']);
  });

  it('reports a row press with its data and position', () => {
    const onRowClick = vi.fn();
    draw({ onRowClick });
    fireEvent.click(screen.getByTestId('table-row-1-press'));
    expect(onRowClick).toHaveBeenCalledWith(data[1], 1);
  });

  it('shows five skeleton rows while loading, or the caller’s loading component', async () => {
    const { rerender } = draw({ loading: true });
    expect(screen.getByTestId('table-loading').children).toHaveLength(5);
    await waitFor(() => expect(screen.queryByTestId('table-row-0')).toBeNull());
    expect(screen.getByTestId('table-header-name')).toBeTruthy();
    rerender({ loadingComponent: <span data-testid="spinner" /> });
    expect(screen.getByTestId('spinner')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('table-loading')).toBeNull());
  });

  it('shows emptyText with no rows, or the caller’s empty component', () => {
    const { rerender } = draw({ data: [] });
    expect(screen.getByTestId('table-empty').textContent).toBe('Nothing here');
    rerender({ emptyStateComponent: <span data-testid="nothing" /> });
    expect(screen.getByTestId('nothing')).toBeTruthy();
  });

  it('draws header and body cells of a column at the same width', () => {
    draw({ selectable: true });
    measure(400);
    const header = screen.getByTestId('table-header');
    const row = screen.getByTestId('table-row-0');
    const headerWidths = Array.from(header.children).map(widthOf);
    const rowWidths = Array.from(row.children).map(widthOf);
    expect(rowWidths).toEqual(headerWidths);
    expect(headerWidths[0]).toBeCloseTo(TABLE_CHECKBOX_COLUMN_WIDTH * factor);
    expect(headerWidths[2]).toBeCloseTo(80 * factor);
    expect(headerWidths.reduce((sum, width) => sum + width, 0)).toBeCloseTo(400);
    expect(recorded.horizontal?.scrollEnabled).toBe(false);
  });

  it('scrolls sideways when the columns need more than the screen', () => {
    draw({ columns: [...columns, { key: 'note', label: 'Note', width: 600 }] });
    measure(320);
    expect(recorded.horizontal?.scrollEnabled).toBe(true);
  });

  it('takes a line of its own in a form, never sharing one', () => {
    expect(lineOf(<Table emptyText="x" columns={columns} data={data} />)).toBe('line');
  });
});

describe('layoutColumns', () => {
  it('fixes numeric and px widths, shares a percent of the space, and splits the rest', () => {
    const layout = layoutColumns(
      [{ width: 100 }, { width: '50px' }, { width: '25%' }, {}, {}],
      1000,
      1,
    );
    expect(layout.widths).toEqual([100, 50, 250, 300, 300]);
    expect(layout).toMatchObject({ total: 1000, scrolls: false });
  });

  it('never squeezes a shared column below its floor, and then scrolls', () => {
    const layout = layoutColumns([{ minWidth: 150 }, {}], 200, 2);
    expect(layout.widths).toEqual([300, TABLE_COLUMN_MIN_WIDTH * 2]);
    expect(layout.scrolls).toBe(true);
  });

  it('takes percents of the room after the checkbox column, so 100% fits without scrolling', () => {
    const leading = TABLE_CHECKBOX_COLUMN_WIDTH * factor;
    const layout = layoutColumns([{ width: '30%' }, { width: '70%' }], 400, factor, leading);
    expect(layout.widths).toEqual([0.3 * (400 - leading), 0.7 * (400 - leading)]);
    expect(layout.total).toBeCloseTo(400);
    expect(layout.scrolls).toBe(false);
  });

  it('counts the leading checkbox column', () => {
    expect(layoutColumns([{}], 300, 1, 48)).toMatchObject({ widths: [252], total: 300 });
  });
});

describe('scrollerHeight', () => {
  it('reads a number or px as design px and passes a percent through', () => {
    expect(scrollerHeight(undefined, 2)).toBeUndefined();
    expect(scrollerHeight(100, 2)).toBe(200);
    expect(scrollerHeight('120px', 2)).toBe(240);
    expect(scrollerHeight('50%', 2)).toBe('50%');
  });
});

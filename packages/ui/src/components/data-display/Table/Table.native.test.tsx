/**
 * The native `Table` (FUT-7903, part A): header, rows, sorting, selection,
 * the loading and empty states, and the column layout that keeps header and
 * body cells aligned. jsdom lays nothing out, so the outer view's width is
 * handed to the `onLayout` it was drawn with.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { scrollerHeight, Table } from './Table.native';
import type { TableProps } from './Table.types.native';
import { layoutColumns } from './Table.layout';
import { TABLE_CHECKBOX_COLUMN_WIDTH, TABLE_COLUMN_MIN_WIDTH, TABLE_DENSITY_METRICS, TABLE_VIRTUAL_ROW_HEIGHT } from './Table.metrics';
import { cellScaleCap } from './TableParts.native';
import { estimateText } from '../HeatMap/heat-map-measure.base';
import { lineOf } from '../../form/Form/Form.inline.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

type Layout = (event: { nativeEvent: { layout: { width: number; height: number } } }) => void;
const recorded: { onLayout?: Layout; horizontal?: Record<string, unknown>; rows?: Record<string, unknown> } = {};
/** The platform the table believes it runs on: the web by default, a phone for the device-only cell label. */
const platform = vi.hoisted(() => ({ os: 'web' }));
/** The reader's font scale the table reads from the window; 1 unless a test enlarges it. */
const reader = vi.hoisted(() => ({ fontScale: 1 }));

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return {
    ...actual,
    useWindowDimensions: () => ({ ...actual.useWindowDimensions(), fontScale: reader.fontScale }),
    Platform: new Proxy(actual.Platform, {
      get: (target, key) => (key === 'OS' ? platform.os : Reflect.get(target, key)),
    }),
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
  platform.os = 'web';
  reader.fontScale = 1;
  vi.restoreAllMocks();
});

/** Makes the reader's text `scale` times larger; `afterEach` puts it back to 1. */
function readAtFontScale(scale: number) {
  reader.fontScale = scale;
}

/** Makes the table believe it runs on a phone; `afterEach` puts it back on the web. */
function runOnDevice() {
  platform.os = 'ios';
}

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
    expect(screen.getByRole('button', { name: 'Ordenar por Name, sem ordenação' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'selecionar linha 2' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'selecionar todas' })).toBeTruthy();
  });

  it('sorts: a sortable header is a named button that starts at asc and flips the sorted column', () => {
    const onSortChange = vi.fn();
    const { rerender } = draw({ sortable: true, onSortChange });
    const button = screen.getByRole('button', { name: 'Sort by Name, not sorted' });
    fireEvent.click(button);
    expect(onSortChange).toHaveBeenLastCalledWith('name', 'asc');
    expect(screen.queryByRole('button', { name: 'Sort by Qty, not sorted' })).not.toBeNull();

    rerender({ sortConfig: { key: 'name', direction: 'asc' } });
    expect(screen.getByTestId('table-header-name-sort-asc')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sort by Name, sorted ascending' }));
    expect(onSortChange).toHaveBeenLastCalledWith('name', 'desc');

    rerender({ sortConfig: { key: 'name', direction: 'desc' } });
    expect(screen.getByTestId('table-header-name-sort-desc')).toBeTruthy();
  });

  it('says a sortable header’s direction in its name, which a device reads: not sorted, ascending, descending (FUT-8559)', () => {
    const { rerender } = draw({ sortable: true });
    expect(screen.getByRole('button', { name: 'Sort by Name, not sorted' })).toBeTruthy();
    rerender({ sortConfig: { key: 'name', direction: 'asc' } });
    expect(screen.getByRole('button', { name: 'Sort by Name, sorted ascending' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sort by Qty, not sorted' })).toBeTruthy();
    rerender({ sortConfig: { key: 'name', direction: 'desc' } });
    expect(screen.getByRole('button', { name: 'Sort by Name, sorted descending' })).toBeTruthy();
    // The column header carries the web's aria-sort too.
    expect(screen.getAllByRole('columnheader')[0]).toHaveAttribute('aria-sort', 'descending');
    // A host's pt-BR sortBy gets the pt-BR words.
    rerender({ labels: { sortBy: (header) => `Ordenar por ${header}` }, sortConfig: { key: 'qty', direction: 'asc' } });
    expect(screen.getByRole('button', { name: 'Ordenar por Qty, ordem crescente' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ordenar por Name, sem ordenação' })).toBeTruthy();
  });

  it('carries the table, row, column header and cell roles, named by aria-label, as on the web (FUT-8553)', () => {
    draw({ 'aria-label': 'Pedidos', selectable: true, sortable: true });
    const table = screen.getByRole('table', { name: 'Pedidos' });
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    // The checkbox column and the two data columns.
    expect(within(table).getAllByRole('columnheader')).toHaveLength(3);
    expect(within(table).getAllByRole('cell')).toHaveLength(6);
    expect(within(screen.getByTestId('table-row-0')).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['', 'Coxinha', '3']);
    // The sort button sits inside its column header.
    expect(screen.getByRole('button', { name: 'Sort by Name, not sorted' }).closest('[role="columnheader"]')).toHaveTextContent('Name');
  });

  it('reads a cell with its column header on a device, which has no grid role (FUT-8553)', () => {
    runOnDevice();
    draw();
    expect(screen.getByLabelText('Name, Coxinha')).toBeTruthy();
    expect(screen.getByLabelText('Qty, 1')).toBeTruthy();
  });

  it('keeps a long amount inside its cell: its column grows to the amount, and the cell clips (FUT-8543)', () => {
    const amount = 'R$ 1.234.567.890,12';
    expect(amount).toHaveLength(19);
    draw({
      columns: [
        { key: 'name', label: 'Name' },
        { key: 'total', label: 'Total', width: 96, align: 'right' },
      ],
      data: [{ id: 'a', name: 'Coxinha', total: amount }],
    });
    measure(390);
    const cell = screen.getByText(amount).parentElement as HTMLElement;
    const padding = TABLE_DENSITY_METRICS.normal.cellPadding[1] * factor;
    // The widest unbreakable run, at the cell's type size, fits inside the cell's padding.
    const run = estimateText('1.234.567.890,12', TABLE_DENSITY_METRICS.normal.fontSize * factor);
    expect(widthOf(cell) - 2 * padding).toBeGreaterThanOrEqual(run);
    expect(widthOf(screen.getByTestId('table-header-total'))).toBe(widthOf(cell));
    // Nothing a cell holds paints over its neighbour.
    expect(cell).toHaveStyle({ overflowX: 'hidden', overflowY: 'hidden' });
  });

  it('widens a percent-wide amount column to its amount, so no digit is clipped (FUT-8543)', () => {
    draw({
      columns: [
        { key: 'name', label: 'Name' },
        { key: 'total', label: 'Total', width: '20%', align: 'right' },
      ],
      data: [{ id: 'a', name: 'Coxinha', total: 'R$ 99,90' }],
    });
    measure(342);
    const cell = screen.getByText('R$ 99,90').parentElement as HTMLElement;
    const padding = TABLE_DENSITY_METRICS.normal.cellPadding[1] * factor;
    const run = estimateText('99,90', TABLE_DENSITY_METRICS.normal.fontSize * factor);
    expect(widthOf(cell) - 2 * padding).toBeGreaterThanOrEqual(run);
  });

  it("widens an amount column with the reader's font scale (FUT-8543, FUT-8555)", () => {
    readAtFontScale(2);
    const amount = 'R$ 1.234.567.890,12';
    draw({
      columns: [
        { key: 'name', label: 'Name' },
        { key: 'total', label: 'Total', width: 96, align: 'right' },
      ],
      data: [{ id: 'a', name: 'Coxinha', total: amount }],
    });
    measure(390);
    const cell = screen.getByText(amount).parentElement as HTMLElement;
    const padding = TABLE_DENSITY_METRICS.normal.cellPadding[1] * factor;
    const run = estimateText('1.234.567.890,12', TABLE_DENSITY_METRICS.normal.fontSize * factor);
    expect(widthOf(cell) - 2 * padding).toBeGreaterThanOrEqual(2 * run);
  });

  it.each([1.5, 2, 3])(
    'keeps a spaced amount on one line in a virtual row at font scale %s: its column fits the whole amount at the scale it is drawn at (FUT-8673)',
    (scale) => {
      readAtFontScale(scale);
      const spaced = ['R$ 0,50', 'US$ 12,00', '12 x R$ 9,90'];
      draw({
        columns: [
          { key: 'name', label: 'Name' },
          { key: 'total', label: 'Total', width: 96, align: 'right' },
        ],
        data: Array.from({ length: 150 }, (_, index) => ({ id: index, name: 'Coxinha', total: spaced[index % spaced.length] })),
        virtualScrolling: true,
        containerHeight: 400,
      });
      measure(390);
      const cap = cellScaleCap(theme, 'normal', TABLE_VIRTUAL_ROW_HEIGHT * factor) ?? scale;
      const drawnScale = Math.min(scale, cap);
      const cell = screen.getAllByText('R$ 0,50')[0]?.parentElement as HTMLElement;
      const room = widthOf(cell) - 2 * TABLE_DENSITY_METRICS.normal.cellPadding[1] * factor;
      for (const amount of spaced) {
        expect(room).toBeGreaterThanOrEqual(estimateText(amount, TABLE_DENSITY_METRICS.normal.fontSize * factor) * drawnScale);
      }
    },
  );

  it('gives a cell no name on a device when its column label is empty, never ", <text>" (FUT-8673)', () => {
    runOnDevice();
    draw({ columns: [{ key: 'name', label: '' }] });
    expect(screen.getByText('Coxinha').parentElement?.getAttribute('aria-label')).toBeNull();
  });

  it('draws a sortable header cell as the same row box as a plain one, so its label sits where it did (FUT-8553)', () => {
    draw({
      sortable: true,
      columns: [...columns, { key: 'note', label: 'Note', sortable: false }],
      sortConfig: { key: 'name', direction: 'asc' },
    });
    measure(390);
    const [name, qty, note] = screen.getAllByRole('columnheader').map(header => header as HTMLElement);
    const body = screen.getByText('Coxinha').parentElement as HTMLElement;
    // The header box has its column's width, like the body cell, and lays its button out in a row,
    // where the button stretches to the row's height and centres its label as a plain header does.
    expect(widthOf(name as HTMLElement)).toBe(widthOf(body));
    for (const header of [name, qty]) expect(header).toHaveStyle({ display: 'flex', flexDirection: 'row' });
    expect(note).toHaveStyle({ flexDirection: 'row', alignItems: 'center' });
    expect(within(name as HTMLElement).getByRole('button')).toHaveStyle({ alignItems: 'center' });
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

  it('takes a fixed column raised to its minWidth out of the shared room, so the table still fits (FUT-8543)', () => {
    expect(layoutColumns([{ width: 96, minWidth: 180 }, {}], 400, 1)).toMatchObject({
      widths: [180, 220],
      total: 400,
      scrolls: false,
    });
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

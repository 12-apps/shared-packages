/**
 * The web Table as a comparison (FUT-9402): each new prop on its own, and a
 * table that sets none of them, which draws no attribute, style or element
 * of theirs.
 */
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Table } from '../Table';
import type { ColumnConfig, TableProps } from '../Table.types';

const theme = createTheme();

const COLUMNS: ColumnConfig[] = [
  { key: 'part', label: 'Part' },
  { key: 'small', label: 'Small', align: 'center' },
  { key: 'large', label: 'Large', align: 'center' },
];
const ROWS = [
  { id: 'a', part: 'Drawer', small: 1, large: 2 },
  { id: 'b', part: 'Shelf', small: 3, large: 4 },
  { id: 'c', part: 'Door', small: 5, large: 6 },
];

const draw = (props: Partial<TableProps> = {}) =>
  render(
    <ThemeProvider theme={theme}>
      <Table emptyText="No parts" columns={COLUMNS} data={ROWS} {...props} />
    </ThemeProvider>,
  );

/** The columns with `key` given more config. */
const withColumn = (key: string, more: Partial<ColumnConfig>): ColumnConfig[] =>
  COLUMNS.map((column) => (column.key === key ? { ...column, ...more } : column));

/** The body row holding `text`. */
const rowOf = (text: string): HTMLElement => {
  const row = screen.getByText(text).closest('tr');
  if (!row) throw new Error(`no row holds ${text}`);
  return row;
};

/** The text of each body row, in order. */
const bodyRows = (): string[] =>
  screen.getAllByRole('rowgroup').slice(1).flatMap((group) => within(group).getAllByRole('row').map((line) => line.textContent ?? ''));

const HOVER = theme.palette.action.hover.replace(/\s/g, '');
const groundOf = (cell: Element): string => (cell as HTMLElement).style.backgroundColor.replace(/\s/g, '');

describe('Table as a comparison, on the web', () => {
  it('draws nothing of the new props when a table sets none of them', () => {
    const { container } = draw();
    expect(container.querySelectorAll('tbody')).toHaveLength(1);
    expect(container.querySelectorAll('tbody th')).toHaveLength(0);
    expect(container.querySelectorAll('tr[data-testid]')).toHaveLength(0);
    expect(container.querySelectorAll('[aria-label], [aria-hidden]')).toHaveLength(0);
    const styles = Array.from(container.querySelectorAll('th, td'), (cell) => cell.getAttribute('style') ?? '');
    expect(styles.filter((style) => /background|vertical-align/.test(style))).toEqual([]);
  });

  it('rowHeader makes the column\'s cells the headers of their rows', () => {
    draw({ columns: withColumn('part', { rowHeader: true }) });
    const header = within(rowOf('Shelf')).getByRole('rowheader', { name: 'Shelf' });
    expect(header.tagName).toBe('TH');
    expect(header.getAttribute('scope')).toBe('row');
    expect(within(rowOf('Shelf')).getAllByRole('cell')).toHaveLength(2);
  });

  it('header is drawn in place of the label, which stays the column\'s name', () => {
    draw({ columns: withColumn('large', { header: <strong data-testid="head">Largest</strong> }) });
    const cell = screen.getByRole('columnheader', { name: 'Large' });
    expect(cell.contains(screen.getByTestId('head'))).toBe(true);
    expect(cell.textContent).toBe('Largest');
  });

  it('header sits inside a sortable column\'s button, which keeps its name and sorts', () => {
    const onSortChange = vi.fn();
    draw({ columns: withColumn('large', { header: <strong>Largest</strong> }), sortable: true, onSortChange });
    const button = screen.getByRole('button', { name: 'Sort by Large' });
    expect(button.textContent).toBe('Largest');
    fireEvent.click(button);
    expect(onSortChange).toHaveBeenCalledWith('large', 'asc');
  });

  it('shaded grounds the header and every cell of its column, and no other', () => {
    const { container } = draw({ columns: withColumn('small', { shaded: true }) });
    for (const row of container.querySelectorAll('tr')) {
      expect(Array.from(row.children, groundOf)).toEqual(['', HOVER, '']);
    }
  });

  it('cellLabel is what a screen reader reads, and the drawn mark is hidden from it', () => {
    const cellLabel = (value: unknown) => (value === 1 ? 'Included' : undefined);
    draw({ columns: withColumn('small', { cellLabel, render: (value) => <i data-testid={`mark-${String(value)}`}>{String(value)}</i> }) });
    expect(screen.getByRole('cell', { name: 'Included' })).toBeTruthy();
    expect(screen.getByTestId('mark-1').closest('[aria-hidden="true"]')).not.toBeNull();
    // A cell given no words says what it draws.
    expect(screen.getByRole('cell', { name: '3' })).toBeTruthy();
    expect(screen.getByTestId('mark-3').closest('[aria-hidden="true"]')).toBeNull();
  });

  it('cellLabel hears the value and the row', () => {
    const cellLabel = vi.fn(() => 'Yes');
    draw({ columns: withColumn('small', { cellLabel }) });
    expect(cellLabel).toHaveBeenCalledWith(3, ROWS[1]);
  });

  it('verticalAlign places the column\'s cells, header included', () => {
    const { container } = draw({ columns: withColumn('small', { verticalAlign: 'top' }) });
    for (const row of container.querySelectorAll('tr')) {
      expect(Array.from(row.children, (cell) => (cell as HTMLElement).style.verticalAlign)).toEqual(['', 'top', '']);
      // Placing a column does not shade it.
      expect(Array.from(row.children, groundOf)).toEqual(['', '', '']);
    }
  });

  it('headerVerticalAlign places the header alone', () => {
    const { container } = draw({ columns: withColumn('small', { headerVerticalAlign: 'bottom' }) });
    const [head, first] = container.querySelectorAll('tr');
    expect((head?.children[1] as HTMLElement).style.verticalAlign).toBe('bottom');
    expect((first?.children[1] as HTMLElement).style.verticalAlign).toBe('');
  });

  it('verticalAlign places a virtual cell\'s content too', () => {
    draw({
      columns: withColumn('small', { verticalAlign: 'bottom' }),
      virtualScrolling: true,
      containerHeight: 300,
      rowHeight: 60,
    });
    const box = within(rowOf('Drawer')).getByText('1') as HTMLElement;
    expect(box.style.alignItems).toBe('flex-end');
    expect(within(rowOf('Drawer')).getByText('2').style.alignItems).toBe('center');
  });

  it('rowTestId names each row, and a row it returns nothing for has none', () => {
    const { container } = draw({ rowTestId: ({ id }, index) => (index === 1 ? undefined : `part-${String(id)}-${index}`) });
    const ids = Array.from(container.querySelectorAll('tbody tr'), (line) => line.getAttribute('data-testid'));
    expect(ids).toEqual(['part-a-0', null, 'part-c-2']);
  });

  it('plain draws no radius and a 2px rule under the header, over the rows\' 1px', () => {
    const { container } = draw({ variant: 'plain' });
    const table = container.querySelector('table') as HTMLElement;
    const rule = (selector: string) => window.getComputedStyle(container.querySelector(selector) as HTMLElement).borderBottom;
    expect(window.getComputedStyle(table).borderRadius).toMatch(/^0(px)?$/);
    expect(rule('thead th')).toMatch(/^(2px|0\.125rem) solid/);
    expect(rule('tbody td')).toMatch(/^1px solid/);
  });

  it('plain hands no radius to the scroller of a sticky header', () => {
    const { container, unmount } = draw({ stickyHeader: true, containerHeight: 200 });
    const scroller = () => container.querySelector<HTMLElement>('.MuiTableContainer-root');
    expect(scroller()?.style.borderRadius).not.toBe('');
    unmount();
    const plain = draw({ variant: 'plain', stickyHeader: true, containerHeight: 200 });
    expect(plain.container.querySelector<HTMLElement>('.MuiTableContainer-root')?.style.borderRadius).toBe('');
  });
});

describe('Table sections, on the web', () => {
  const SECTIONS: TableProps['sections'] = [
    { key: 'inside', title: 'Inside', data: ROWS.slice(0, 2) },
    { key: 'none', title: 'Nothing here', data: [] },
    { key: 'outside', data: ROWS.slice(2) },
  ];

  it('draws one tbody a section, under a heading that spans the table and names its rows', () => {
    const { container } = draw({ data: undefined, sections: SECTIONS, selectable: true });
    const bodies = container.querySelectorAll('tbody');
    expect(Array.from(bodies, (body) => body.rows.length)).toEqual([3, 1]);
    const heading = screen.getByRole('columnheader', { name: 'Inside' });
    expect([heading.tagName, heading.getAttribute('scope'), heading.getAttribute('colspan')]).toEqual(['TH', 'colgroup', '4']);
    expect(groundOf(heading)).toBe(HOVER);
  });

  it('draws nothing for a section with no rows, and no heading for one with no title', () => {
    const { container } = draw({ data: undefined, sections: SECTIONS });
    expect(Array.from(container.querySelectorAll('th[scope="colgroup"]'), (cell) => cell.textContent)).toEqual(['Inside']);
    expect(screen.getByText('Door')).toBeTruthy();
  });

  it('counts a row\'s index across the sections', () => {
    const { container } = draw({ data: undefined, sections: SECTIONS, rowTestId: (_row, index) => `row-${index}` });
    const ids = Array.from(container.querySelectorAll('tr[data-testid]'), (line) => line.getAttribute('data-testid'));
    expect(ids).toEqual(['row-0', 'row-1', 'row-2']);
  });

  it('wins over data, and selects every section\'s rows at once', () => {
    const onSelectionChange = vi.fn();
    draw({ data: [{ id: 'z', part: 'Elsewhere' }], sections: SECTIONS, selectable: true, onSelectionChange });
    expect(bodyRows()).toEqual(['Inside', 'Drawer12', 'Shelf34', 'Door56']);
    fireEvent.click(screen.getByRole('checkbox', { name: 'select all' }));
    expect(onSelectionChange).toHaveBeenCalledWith(['a', 'b', 'c']);
  });

  it('is empty when no section has a row', () => {
    draw({ data: undefined, sections: [{ key: 'none', title: 'Nothing here', data: [] }] });
    expect(bodyRows()).toEqual(['No parts']);
  });

  it('draws every row under virtualScrolling', () => {
    const many = Array.from({ length: 60 }, (_, id) => ({ id, part: `Part ${id}` }));
    draw({ data: undefined, sections: [{ key: 'all', title: 'All', data: many }], virtualScrolling: true, containerHeight: 200 });
    expect(screen.getAllByText(/^Part \d+$/)).toHaveLength(60);
  });
});

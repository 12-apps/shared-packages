/**
 * The web Table with its first column fixed (FUT-9403): what sticks, on which
 * ground, how wide it may be, and a table without the prop, which stays as it
 * was. jsdom lays nothing out: where the column stands is read in a browser.
 */
import { ThemeProvider, alpha, createTheme } from '@mui/material/styles';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Table, type ColumnConfig, type TableProps } from '../index';

const theme = createTheme();

const COLUMNS: ColumnConfig[] = [
  { key: 'part', label: 'Part', rowHeader: true },
  { key: 'small', label: 'Small' },
  { key: 'large', label: 'Large' },
];
const drawer = { id: 'a', part: 'Drawer', small: 1, large: 2 };
const shelf = { id: 'b', part: 'Shelf', small: 3, large: 4 };
const HALF = 'calc(var(--table-shown-width, 100vw) / 2)';

const table = (props: Partial<TableProps>) => (
  <ThemeProvider theme={theme}>
    <Table emptyText="No parts" columns={COLUMNS} data={[drawer, shelf]} fixedColumns={{ left: 1 }} {...props} />
  </ThemeProvider>
);
const draw = (props: Partial<TableProps> = {}) => {
  const view = render(table(props));
  return { ...view, again: (next: Partial<TableProps>) => view.rerender(table(next)) };
};

const withFirst = (more: Partial<ColumnConfig>): ColumnConfig[] =>
  COLUMNS.map((column, at) => (at === 0 ? { ...column, ...more } : column));

/** Every row's cells, the header's first. */
const rows = (): HTMLElement[][] =>
  Array.from(screen.getByRole('table').querySelectorAll('tr'), (row) => Array.from(row.children) as HTMLElement[]);
const sticks = () => rows().map((cells) => cells.map((cell) => cell.style.position === 'sticky'));
const first = (at = 1) => rows()[at]?.[0] as HTMLElement;
const tight = (value: string) => value.replace(/\s/g, '');
/** A custom property as the row's or the table's rules give it to `element`. */
const told = (element: Element | null, name: string) =>
  tight(window.getComputedStyle(element as Element).getPropertyValue(name));
const ROW = '--table-row-tint';
const SURFACE = '--table-surface-tint';
const primary = (value: number) => tight(alpha(theme.palette.primary.main, value));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('Table with its first column fixed, on the web', () => {
  it('sticks the first cell of the header and of every row at the scroller\'s left, and no other', () => {
    draw();
    expect(sticks()).toEqual([[true, false, false], [true, false, false], [true, false, false]]);
    expect(rows().map(([cell]) => cell?.style.insetInlineStart)).toEqual(['0', '0', '0']);
  });

  it('sticks it over what passes under it, on paper with the row\'s and the table\'s washes laid again', () => {
    draw();
    const { zIndex, backgroundColor, backgroundImage } = first().style;
    const paper = document.createElement('i');
    paper.style.color = theme.palette.background.paper;
    expect([zIndex, backgroundColor]).toEqual(['2', paper.style.color]);
    const washes = [ROW, SURFACE].map(tint => `linear-gradient(var(${tint}),var(${tint}))`);
    expect(tight(backgroundImage)).toBe(washes.join());
  });

  it('lays a shaded column\'s ground over them, and keeps its vertical place', () => {
    draw({ columns: withFirst({ shaded: true, verticalAlign: 'top' }) });
    const hover = tight(theme.palette.action.hover);
    expect(tight(first().style.backgroundImage).startsWith(`linear-gradient(${hover},${hover}),`)).toBe(true);
    expect([first(0).style.verticalAlign, first().style.verticalAlign]).toEqual(['top', 'top']);
  });

  it('is no wider than half of what the table shows, whatever width the column asks for', () => {
    draw({ columns: withFirst({ minWidth: 320, width: '20rem' }) });
    expect(rows().map(([cell]) => cell?.style.maxWidth)).toEqual([HALF, HALF, HALF]);
    expect(first(0).style.minWidth).toBe(`min(20rem, ${HALF})`);
    expect(first().style.overflowWrap).toBe('break-word');
  });

  it('asks for no width a column did not', () => {
    draw();
    expect([first(0).style.minWidth, first(0).style.width]).toEqual(['', '']);
  });

  it('tells its cells the width the scroller shows, in every state of the table', () => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(300);
    const shown = () =>
      (screen.getByRole('table').parentElement as HTMLElement).style.getPropertyValue('--table-shown-width');
    const { again } = draw();
    expect(shown()).toBe('300px');
    again({ loading: true });
    expect(shown()).toBe('300px');
    again({ data: [] });
    expect(shown()).toBe('300px');
    again({ data: [], fixedColumns: undefined });
    expect(shown()).toBe('');
  });

  it('is no scroller itself, and keeps each cell\'s rule on the cell', () => {
    draw();
    const { overflow, borderCollapse } = window.getComputedStyle(screen.getByRole('table'));
    expect([overflow, borderCollapse]).toEqual(['clip', 'separate']);
  });

  it('lets the checkbox column scroll away, and sticks the label after it', () => {
    draw({ selectable: true });
    expect(sticks()).toEqual(Array.from({ length: 3 }, () => [false, true, false, false]));
  });

  it('sticks the first shown column when `responsive` hides others', () => {
    draw({ responsive: true, columnPriorities: [1, 2, 3] });
    expect(sticks().every(([cell, ...rest]) => cell === true && !rest.includes(true))).toBe(true);
  });

  it('sticks it while the table loads', () => {
    draw({ loading: true, selectable: true });
    expect(sticks()).toEqual(Array.from({ length: 6 }, () => [false, true, false, false]));
  });

  it('sticks it in each section, whose heading is no cell of it', () => {
    draw({ data: undefined, sections: [{ key: 'in', title: 'Inside', data: [drawer] }, { key: 'out', data: [shelf] }] });
    expect(sticks()).toEqual([[true, false, false], [false], [true, false, false], [true, false, false]]);
  });

  it('sticks it in a window of virtual rows', () => {
    const data = Array.from({ length: 100 }, (_, id) => ({ id, part: `Part ${id}`, small: 1, large: 2 }));
    draw({ data, virtualScrolling: true, containerHeight: 200, rowHeight: 40 });
    const drawn = sticks().filter((cells) => cells.length === 3);
    expect(drawn.length).toBeGreaterThan(3);
    expect(drawn.every(([cell, ...rest]) => cell === true && !rest.includes(true))).toBe(true);
  });

  it('follows the prop when the table is drawn again', () => {
    const { again } = draw({ fixedColumns: undefined });
    expect(sticks().flat()).not.toContain(true);
    again({});
    expect(sticks().map(([cell]) => cell)).toEqual([true, true, true]);
  });
});

describe('Table with its first column fixed: the washes it is told, on the web', () => {
  const head = () => screen.getByRole('table').querySelector('thead');
  const row = (at: number) => rows()[at]?.[0]?.parentElement ?? null;

  it('none for a plain row', () => {
    draw({ variant: 'plain' });
    expect([told(screen.getByRole('table'), ROW), told(screen.getByRole('table'), SURFACE)]).toEqual([
      'transparent',
      'transparent',
    ]);
  });

  it('the header\'s', () => {
    draw();
    expect(told(head(), ROW)).toBe(primary(0.1));
  });

  it('an even row\'s stripe', () => {
    draw({ variant: 'striped', stripeColor: 'primary' });
    expect(told(row(2), ROW)).toBe(tight(window.getComputedStyle(row(2) as Element).backgroundColor));
    expect(told(row(2), ROW)).not.toBe(told(row(1), ROW));
  });

  it('a selected row\'s, over its stripe', () => {
    draw({ variant: 'striped', selectable: true, selectedRows: ['b'] });
    expect(told(row(2), ROW)).toBe(primary(0.12));
  });

  it('the gradient\'s first stops', () => {
    draw({ variant: 'gradient' });
    expect([told(screen.getByRole('table'), SURFACE), told(head(), ROW)]).toEqual([primary(0.05), primary(0.15)]);
  });

  it('none under a sticky header, which stands on its own paper', () => {
    draw({ variant: 'gradient', stickyHeader: true, containerHeight: 200 });
    expect([told(head(), SURFACE), told(head(), ROW)]).toEqual(['transparent', 'transparent']);
  });
});

describe('Table without a fixed column, on the web', () => {
  it.each<TableProps['fixedColumns']>([undefined, {}, { left: 0 }, { right: 1 }])('is as it was for %j', (fixedColumns) => {
    vi.spyOn(console, 'warn').mockReturnValue();
    draw({ fixedColumns, variant: 'gradient', selectable: true, selectedRows: ['a'] });
    expect(sticks().flat()).not.toContain(true);
    const { overflow, borderCollapse } = window.getComputedStyle(screen.getByRole('table'));
    expect([overflow, borderCollapse]).toEqual(['hidden', 'collapse']);
    expect(told(rows()[1]?.[0]?.parentElement ?? null, ROW)).toBe('');
    expect((screen.getByRole('table').parentElement as HTMLElement).style.getPropertyValue('--table-shown-width')).toBe('');
  });
});

describe('Table asked to fix more than its first column', () => {
  it.each<TableProps['fixedColumns']>([{ left: 2 }, { left: 1, right: 1 }, { right: 1 }])('warns once for %j', (fixedColumns) => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue();
    const { again } = draw({ fixedColumns });
    again({ fixedColumns: { ...fixedColumns } });
    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('`fixedColumns` fixes the first column only'));
  });

  it('says nothing for what is supported, nor in production', () => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue();
    draw();
    vi.stubEnv('NODE_ENV', 'production');
    draw({ fixedColumns: { left: 2 } });
    expect(warn).not.toHaveBeenCalled();
  });

  it('fixes the first column alone for a `left` above 1', () => {
    vi.spyOn(console, 'warn').mockReturnValue();
    draw({ fixedColumns: { left: 2 } });
    expect(sticks()).toEqual(Array.from({ length: 3 }, () => [true, false, false]));
  });
});

describe('Table section heading, on the web', () => {
  it.each<[TableProps['density'], string]>([['compact', '0.75rem'], ['normal', '1rem'], ['comfortable', '1.5rem']])(
    'wraps within the scroller less a %s cell\'s own padding',
    (density, padding) => {
      draw({ density, fixedColumns: undefined, data: undefined, sections: [{ key: 'in', title: 'Inside', data: [drawer] }] });
      const room = `calc(var(--table-shown-width, 100vw) - 2 * ${padding} + 0.0625rem)`;
      expect(screen.getByText('Inside').style.maxWidth).toBe(`min(100%, ${room})`);
    },
  );
});

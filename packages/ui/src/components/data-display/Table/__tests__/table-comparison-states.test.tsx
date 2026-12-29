/**
 * The web Table as a comparison, in the states it passes through (FUT-9402):
 * a header that draws nothing, a table that loads, one drawn again with other
 * sections, and the looks a section's heading and `plain` rest on.
 */
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Table, type ColumnConfig, type TableProps, type TableSection } from '../index';

const theme = createTheme();

const COLUMNS: ColumnConfig[] = [
  { key: 'part', label: 'Part' },
  { key: 'small', label: 'Small' },
  { key: 'large', label: 'Large' },
];
const drawer = { id: 'a', part: 'Drawer', small: 1, large: 2 };
const shelf = { id: 'b', part: 'Shelf', small: 3, large: 4 };

const table = (props: Partial<TableProps>) => (
  <ThemeProvider theme={theme}>
    <Table emptyText="No parts" columns={COLUMNS} data={[drawer, shelf]} {...props} />
  </ThemeProvider>
);
const draw = (props: Partial<TableProps> = {}) => {
  const view = render(table(props));
  return { ...view, again: (next: Partial<TableProps>) => view.rerender(table(next)) };
};

/** The columns with `key` given more config. */
const withColumn = (key: string, more: Partial<ColumnConfig>): ColumnConfig[] =>
  COLUMNS.map((column) => (column.key === key ? { ...column, ...more } : column));

const HOVER = theme.palette.action.hover.replace(/\s/g, '');
const isShaded = (cell: Element): boolean => (cell as HTMLElement).style.backgroundColor.replace(/\s/g, '') === HOVER;
const asColour = (value: string): string => {
  const probe = document.createElement('i');
  probe.style.color = value;
  return probe.style.color;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Table header, on the web', () => {
  it.each([false, true, '', null])('draws the label for a header of %j, and names nothing twice', (header) => {
    draw({ columns: withColumn('small', { header }) });
    const cell = screen.getByRole('columnheader', { name: 'Small' });
    expect([cell.textContent, cell.getAttribute('aria-label')]).toEqual(['Small', null]);
  });

  it('draws a header of 0, named by the label', () => {
    draw({ columns: withColumn('small', { header: 0 }) });
    expect(screen.getByRole('columnheader', { name: 'Small' }).textContent).toBe('0');
  });
});

describe('Table loading, on the web', () => {
  const loadingRows = (container: HTMLElement) =>
    Array.from(container.querySelectorAll('tbody tr'), (row) => Array.from(row.children));

  it('shades the column\'s cells', () => {
    const { container } = draw({ loading: true, columns: withColumn('small', { shaded: true }) });
    const rows = loadingRows(container);
    expect(rows.map((cells) => cells.map(isShaded))).toEqual(rows.map(() => [false, true, false]));
  });

  it('draws the checkbox column\'s cell first when rows can be selected, as the header does', () => {
    const { container } = draw({ loading: true, selectable: true, columns: withColumn('small', { shaded: true }) });
    const rows = loadingRows(container);
    expect(rows.map((cells) => cells.map(isShaded))).toEqual(rows.map(() => [false, false, true, false]));
    expect(rows.map(([first]) => [first?.classList.contains('MuiTableCell-paddingCheckbox'), first?.childElementCount])).toEqual(
      rows.map(() => [true, 0]),
    );
  });
});

describe('Table drawn again, on the web', () => {
  const inside: TableSection = { key: 'inside', title: 'Inside', data: [drawer] };

  it('selects the rows of the sections it was given last, and is empty when they are', () => {
    const onSelectionChange = vi.fn();
    const { again } = draw({ data: undefined, sections: [inside], selectable: true, onSelectionChange });
    again({ data: undefined, sections: [inside, { key: 'outside', data: [shelf] }], selectable: true, onSelectionChange });
    fireEvent.click(screen.getByRole('checkbox', { name: 'select all' }));
    expect(onSelectionChange).toHaveBeenCalledWith(['a', 'b']);
    again({ data: undefined, sections: [{ ...inside, data: [] }] });
    expect(screen.getByText('No parts')).toBeTruthy();
  });

  it('names its rows by the rowTestId it was given last', () => {
    const { container, again } = draw({ rowTestId: (row) => `old-${String(row.id)}` });
    again({ rowTestId: (row) => `new-${String(row.id)}` });
    const ids = Array.from(container.querySelectorAll('tr[data-testid]'), (row) => row.getAttribute('data-testid'));
    expect(ids).toEqual(['new-a', 'new-b']);
  });
});

describe('Table looks, on the web', () => {
  const sections: TableSection[] = [{ key: 'inside', title: 'Inside', data: [drawer, shelf] }];
  const heading = () => screen.getByRole('columnheader', { name: 'Inside' });

  it('draws a section\'s heading as low as its words, which break, in the muted ink, on a row of its own kind', () => {
    draw({ data: undefined, sections });
    const { height, overflowWrap, color } = heading().style;
    expect([height, overflowWrap, color]).toEqual(['auto', 'anywhere', asColour(theme.palette.text.secondary)]);
    expect(heading().closest('tr')?.className).toBe('');
  });

  it('holds the heading\'s words at the scroller\'s left, in a table that is no scroller itself', () => {
    draw({ data: undefined, sections });
    const words = screen.getByText('Inside');
    expect(heading().contains(words)).toBe(true);
    expect([words.style.position, words.style.insetInlineStart]).toEqual(['sticky', '0.75rem']);
    // No wider than its words, or it would have no room to stick in; no wider than the scroller, so it wraps.
    expect(words.style.width).toBe('fit-content');
    expect(words.style.maxWidth).toBe('min(100%, calc(var(--table-shown-width, 100vw) - 2 * 1rem + 0.0625rem))');
    expect(window.getComputedStyle(screen.getByRole('table')).overflow).toBe('clip');
  });

  /** The width the headings are told their scroller shows. */
  const shownWidth = () =>
    (screen.getByRole('table').parentElement as HTMLElement).style.getPropertyValue('--table-shown-width');

  it('tells the headings the width their scroller shows, again when it changes, in no table but theirs', () => {
    const observer = { resized: () => undefined as void, observe: vi.fn(), disconnect: vi.fn() };
    vi.stubGlobal('ResizeObserver', class {
      constructor(resized: () => void) { observer.resized = resized; }
      observe = observer.observe;
      disconnect = observer.disconnect;
    });
    const width = vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(300);
    const { again, unmount } = draw({ data: undefined, sections });
    expect(shownWidth()).toBe('300px');
    expect(observer.observe).toHaveBeenCalledExactlyOnceWith(screen.getByRole('table').parentElement);
    width.mockReturnValue(640);
    observer.resized();
    expect(shownWidth()).toBe('640px');
    again({});
    expect([shownWidth(), observer.disconnect.mock.calls.length]).toEqual(['', 1]);
    again({ data: undefined, sections });
    expect(shownWidth()).toBe('640px');
    unmount();
    expect(observer.disconnect).toHaveBeenCalledTimes(2);
  });

  it('measures the width once where nothing tells of a resize', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(300);
    draw({ data: undefined, sections });
    expect(shownWidth()).toBe('300px');
  });

  it.each<[TableProps['variant'], string]>([['default', 'hidden'], ['plain', 'visible']])(
    'clips the %s variant as %s',
    (variant, overflow) => {
      draw({ variant });
      expect(window.getComputedStyle(screen.getByRole('table')).overflow).toBe(overflow);
    },
  );
});

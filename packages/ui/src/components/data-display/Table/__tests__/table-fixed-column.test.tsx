/**
 * The web Table with its first column fixed (FUT-9403): what sticks, on which
 * ground, how wide it may be, and a table without the prop, which stays as it
 * was. jsdom lays nothing out: where the column stands is read in a browser.
 */
import { ThemeProvider, alpha, createTheme } from '@mui/material/styles';
import { fireEvent, render, screen } from '@testing-library/react';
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

const withButtons = (): ColumnConfig[] =>
  COLUMNS.map((column) => ({ ...column, render: (value) => <button type="button">{String(value)}</button> }));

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

/** A `ResizeObserver` that says a watched element changed when told, or that a watched one left the page (null). */
const fakeResizeObserver = () => {
  const all = new Set<{ watched: Set<Element>; run: () => void }>();
  vi.stubGlobal('ResizeObserver', class {
    readonly watched = new Set<Element>();
    readonly run: () => void;
    constructor(run: () => void) {
      this.run = run;
      all.add(this);
    }
    observe(element: Element) { this.watched.add(element); }
    unobserve(element: Element) { this.watched.delete(element); }
    disconnect() { this.watched.clear(); }
  });
  const hears = (watched: Set<Element>, element: Element | null) =>
    element ? watched.has(element) : [...watched].some((one) => !one.isConnected);
  return {
    tell: (element: Element | null) => all.forEach(({ watched, run }) => hears(watched, element) && run()),
  };
};

afterEach(() => {
  vi.unstubAllGlobals();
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
    // Its padding counted in: a host with no reset sizes a cell by its content.
    expect(rows().map(([cell]) => cell?.style.boxSizing)).toEqual(Array(3).fill('border-box'));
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

  it('keeps the held column\'s own width clear when the browser scrolls to a focused control', () => {
    const observers = fakeResizeObserver();
    const widths: Record<string, number> = { Part: 130, Small: 90, Large: 70 };
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function width(this: HTMLElement) {
      return this.isConnected ? (widths[this.textContent ?? ''] ?? 0) : 0;
    });
    const clear = () =>
      (screen.getByRole('table').parentElement as HTMLElement).style.getPropertyValue('scroll-padding-inline-start');
    const { again } = draw({ selectable: true });
    expect(clear()).toBe('130px');

    // Its words wrap at a new width: the cell tells.
    widths.Part = 100;
    observers.tell(first(0).nextElementSibling);
    expect(clear()).toBe('100px');

    // Another column is held: the one that left tells, and the new one is followed.
    const [, ...rest] = COLUMNS;
    again({ selectable: true, columns: rest });
    observers.tell(null);
    expect(clear()).toBe('90px');
    widths.Small = 80;
    observers.tell(first(0).nextElementSibling);
    expect(clear()).toBe('80px');

    // The columns trade places: both cells stay, at the width they had.
    const [label, small, large] = COLUMNS as [ColumnConfig, ColumnConfig, ColumnConfig];
    again({ selectable: true, columns: [large, small, label] });
    expect(clear()).toBe('70px');
    widths.Large = 60;
    observers.tell(first(0).nextElementSibling);
    expect(clear()).toBe('60px');

    again({ fixedColumns: undefined });
    expect(clear()).toBe('');
  });

  describe('with a control partly under the held column', () => {
    const buttons = withButtons();
    const data = [{ id: 'a', part: 'part', small: 'small', large: 'large' }];
    /** Lays the table out from 16 to 316, its first column 130 wide, and each control 64 wide from where `lefts` puts it. */
    const laidOut = (lefts: Record<string, number>, props: Partial<TableProps> = {}) => {
      const moves: number[] = [];
      vi.spyOn(Element.prototype, 'scrollLeft', 'get').mockReturnValue(300);
      vi.spyOn(Element.prototype, 'scrollLeft', 'set').mockImplementation((to) => void moves.push(to));
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(130);
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function box(this: Element) {
        const left = lefts[this.textContent ?? ''];
        return left === undefined ? new DOMRect(16, 0, 300, 200) : new DOMRect(left, 0, 64, 40);
      });
      return { moves, ...draw({ columns: buttons, data, ...props }) };
    };
    const control = (name: string) => screen.getByRole('button', { name });
    /** Whatever takes the focus, a browser may ring it: a clicked field too. */
    const focusOn = (element: HTMLElement) => {
      vi.spyOn(Element.prototype, 'matches').mockReturnValue(true);
      fireEvent.focusIn(element);
      vi.mocked(Element.prototype.matches).mockRestore();
    };
    /** A key's focus comes while it is down. */
    const tabTo = (element: HTMLElement) => {
      fireEvent.keyDown(document.body, { key: 'Tab' });
      fireEvent.blur(document.body);
      focusOn(element);
      fireEvent.keyUp(element, { key: 'Tab' });
    };

    it('moves it beside the column when a key brings the focus, and no other', () => {
      const { moves, again } = laidOut({ part: 40, small: 83, large: 146 });
      tabTo(control('part'));
      tabTo(control('large'));
      expect(moves).toEqual([]);
      tabTo(control('small'));
      // The column ends at 146: 63 of it were under.
      expect(moves).toEqual([237]);
      again({ columns: buttons, data, fixedColumns: undefined });
      tabTo(control('small'));
      expect(moves).toEqual([237]);
    });

    it('leaves a table of sections with no fixed column alone', () => {
      const sections = [{ key: 'in', title: 'Inside', data }];
      const { moves } = laidOut({ small: 83 }, { data: undefined, sections, fixedColumns: undefined });
      tabTo(control('small'));
      expect(moves).toEqual([]);
      expect(screen.getByRole('table').parentElement?.style.getPropertyValue('scroll-padding-inline-start')).toBe('');
    });

    it('moves nothing for a click on it or on its label, with a modifier held too', () => {
      const { moves } = laidOut({ small: 83 });
      const small = control('small');
      fireEvent.keyDown(document.body, { key: 'Tab' });
      fireEvent.pointerDown(small);
      // A held modifier says so again and again.
      fireEvent.keyDown(document.body, { key: 'Shift' });
      focusOn(small);
      fireEvent.pointerUp(small);
      focusOn(small);
      expect(moves).toEqual([]);
    });

    it('moves nothing when the window comes back to it', () => {
      const { moves } = laidOut({ part: 40, small: 83 });
      const small = control('small');
      tabTo(control('part'));
      focusOn(small);
      // The key that left the window never comes up in it.
      fireEvent.keyDown(document.body, { key: 'Tab' });
      fireEvent.blur(window);
      focusOn(small);
      expect(moves).toEqual([]);
    });

    it('measures from the right where the column is held there, right to left', () => {
      // The column stands from 186 to 316.
      const { moves } = laidOut({ small: 142, large: 100 });
      vi.spyOn(window, 'getComputedStyle').mockReturnValue({ direction: 'rtl' } as CSSStyleDeclaration);
      tabTo(screen.getByText('large'));
      expect(moves).toEqual([]);
      tabTo(screen.getByText('small'));
      expect(moves).toEqual([320]);
    });
  });

  it.each<[string, Partial<TableProps>]>([['its rows', {}], ['its loading rows', { loading: true }], ['no rows', { data: [] }]])(
    'is no scroller itself, and keeps each cell\'s rule on the cell, with %s',
    (_state, props) => {
      draw(props);
      const { overflow, borderCollapse } = window.getComputedStyle(screen.getByRole('table'));
      expect([overflow, borderCollapse]).toEqual(['clip', 'separate']);
    },
  );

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

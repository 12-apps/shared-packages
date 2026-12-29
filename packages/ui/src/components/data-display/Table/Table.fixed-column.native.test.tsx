/**
 * The native `Table` with its first column fixed (FUT-9403), and the offset it
 * shares with a section's heading. jsdom lays nothing out, so the table's
 * width is handed to the `onLayout` it was drawn with, and its offset to
 * `onScroll`.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TABLE_CHECKBOX_COLUMN_WIDTH } from './Table.metrics';
import { Table } from './Table.native';
import type { ColumnConfig, TableProps, TableSection } from './index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

type Handler = (event: { nativeEvent: Record<string, unknown> }) => void;

const platform = vi.hoisted(() => ({ os: 'web' }));
const drawn = vi.hoisted(() => ({ onLayout: undefined as unknown, sideways: {} as Record<string, unknown> }));

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  return {
    ...actual,
    Platform: new Proxy(actual.Platform, { get: (of, key) => (key === 'OS' ? platform.os : Reflect.get(of, key)) }),
    View: forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
      if (props.testID === 'table') drawn.onLayout = props.onLayout;
      return createElement(actual.View as React.ElementType, { ...props, ref });
    }),
    ScrollView: forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
      if (props.horizontal) drawn.sideways = props;
      return createElement(actual.ScrollView as React.ElementType, { ...props, ref });
    }),
  };
});

/** Draws as `os` does, until the test ends. */
const runOn = (os: string) => {
  platform.os = os;
};

afterEach(() => {
  platform.os = 'web';
  drawn.onLayout = undefined;
  drawn.sideways = {};
  vi.restoreAllMocks();
});

const theme = createUiTheme();
const factor = theme.density.factor;

/** Three columns of 200: 600 across. */
const COLUMNS: ColumnConfig[] = ['part', 'small', 'large'].map(key => ({ key, label: key, width: 200 / factor }));
const drawer = { id: 'a', part: 'Drawer', small: 1, large: 2 };
const shelf = { id: 'b', part: 'Shelf', small: 3, large: 4 };

const table = (props: Partial<TableProps>) => (
  <UiProvider theme={theme}>
    <Table emptyText="No parts" columns={COLUMNS} data={[drawer, shelf]} fixedColumns={{ left: 1 }} {...props} />
  </UiProvider>
);
const draw = (props: Partial<TableProps> = {}, width = 390) => {
  const view = render(table(props));
  measure(width);
  return { ...view, again: (next: Partial<TableProps>) => view.rerender(table(next)) };
};

const measure = (width: number) =>
  act(() => (drawn.onLayout as Handler)({ nativeEvent: { layout: { width, height: 400 } } }));
const scrollTo = (x: number) =>
  act(() => (drawn.sideways.onScroll as Handler)({ nativeEvent: { contentOffset: { x, y: 0 } } }));

const childrenOf = (element: Element): HTMLElement[] => Array.from(element.children) as HTMLElement[];
const styleOf = (element: Element) => window.getComputedStyle(element);
/** What holds a row's first column in sight: the box round its cell. */
const holder = (testID: string, at = 0) => childrenOf(screen.getByTestId(testID))[at] as HTMLElement;
const moved = (testID: string, at = 0) => holder(testID, at).style.transform;
const cellIn = (testID: string, at = 0) =>
  holder(testID, at).querySelector('[role="cell"], [role="columnheader"], [role="rowheader"]') as HTMLElement;

const asColour = (value: string): string => {
  const probe = document.createElement('i');
  probe.style.backgroundColor = value;
  return probe.style.backgroundColor;
};
/** The grounds painted under the first column's cell, the lowest first. */
const grounds = (testID: string) =>
  childrenOf(holder(testID))
    .filter(layer => styleOf(layer).position === 'absolute')
    .map(layer => styleOf(layer).backgroundColor);
const PAPER = asColour(theme.palette.background.paper);
const NONE = [asColour('transparent'), 'rgba(0, 0, 0, 0)', ''];

describe('native Table with its first column fixed', () => {
  it('moves the first column of the header and of every row with the scroller, past neither end', () => {
    draw();
    const all = () => ['table-header', 'table-row-0', 'table-row-1'].map(id => moved(id));
    expect(all()).toEqual(Array(3).fill('translateX(0px)'));
    scrollTo(120);
    expect(all()).toEqual(Array(3).fill('translateX(120px)'));
    scrollTo(-40);
    expect(all()).toEqual(Array(3).fill('translateX(0px)'));
    scrollTo(900);
    // 195, half of 390, and two of 200: 205 past the width on screen.
    expect(all()).toEqual(Array(3).fill('translateX(205px)'));
  });

  it('lets the checkbox column scroll away before it holds the label', () => {
    draw({ selectable: true });
    const leading = TABLE_CHECKBOX_COLUMN_WIDTH * factor;
    scrollTo(leading / 2);
    expect(moved('table-row-0', 1)).toBe('translateX(0px)');
    scrollTo(leading + 30);
    expect(moved('table-row-0', 1)).toBe('translateX(30px)');
  });

  it('moves it in the loading rows', () => {
    draw({ loading: true });
    scrollTo(50);
    const rows = childrenOf(screen.getByTestId('table-loading'));
    expect(rows.map(row => (childrenOf(row)[0] as HTMLElement).style.transform)).toEqual(rows.map(() => 'translateX(50px)'));
  });

  it('moves it in the virtual rows', () => {
    draw({ virtualScrolling: true, containerHeight: 200 });
    scrollTo(50);
    expect([moved('table-header'), moved('table-row-1')]).toEqual(['translateX(50px)', 'translateX(50px)']);
  });

  it('draws it over the columns that pass under it, on paper', () => {
    draw();
    expect(holder('table-row-0').style.zIndex).toBe('1');
    const [paper, surface, row] = grounds('table-row-0');
    expect(paper).toBe(PAPER);
    expect(NONE).toContain(surface);
    expect(NONE).toContain(row);
  });

  it('lays the row\'s and the table\'s washes over the paper', () => {
    const primary = (value: number) => asColour(alpha(theme.palette.primary.main, value));
    const { again } = draw({ variant: 'gradient' });
    expect(grounds('table-header')).toEqual([PAPER, primary(0.05), primary(0.15)]);
    again({ variant: 'striped' });
    expect(grounds('table-row-1')[2]).toBe(asColour(theme.palette.action.hover));
    again({ variant: 'striped', selectable: true, selectedRows: ['b'] });
    const row = screen.getByTestId('table-row-1');
    const held = childrenOf(childrenOf(row)[1] as HTMLElement)[2] as HTMLElement;
    expect(styleOf(held).backgroundColor).toBe(styleOf(row).backgroundColor);
  });

  it('is no wider than half of what the table shows, its words held to it, the others at their own width', () => {
    const [label, ...others] = COLUMNS;
    draw({ columns: [{ ...label, width: 320 / factor } as ColumnConfig, ...others] });
    expect([cellIn('table-header').style.width, cellIn('table-row-0').style.width]).toEqual(['195px', '195px']);
    expect(styleOf(childrenOf(cellIn('table-header'))[0] as Element).flexShrink).toBe('1');
    expect(styleOf(childrenOf(cellIn('table-row-0'))[0] as Element).flexShrink).toBe('1');
    expect((childrenOf(screen.getByTestId('table-row-0'))[1] as HTMLElement).style.width).toBe('200px');
  });

  it('holds the sortable header, whose button is the whole cell', () => {
    draw({ sortable: true });
    scrollTo(60);
    expect(moved('table-header')).toBe('translateX(60px)');
    expect(within(holder('table-header')).getByRole('button').style.width).toBe('195px');
  });

  it('moves and paints nothing in a table that fits, and keeps its cells when it no longer does', () => {
    draw({}, 800);
    const cell = cellIn('table-row-0');
    expect([moved('table-row-0'), grounds('table-row-0')]).toEqual(['', []]);
    measure(390);
    expect(moved('table-row-0')).toBe('translateX(0px)');
    expect(cellIn('table-row-0')).toBe(cell);
  });

  it.each<TableProps['fixedColumns']>([undefined, {}, { left: 0 }, { right: 1 }])('draws each cell straight in its row for %j', (fixedColumns) => {
    vi.spyOn(console, 'warn').mockReturnValue();
    draw({ fixedColumns });
    expect(childrenOf(screen.getByTestId('table-row-0')).map(cell => [cell.getAttribute('role'), cell.style.width])).toEqual(
      Array(3).fill(['cell', '200px']),
    );
  });

  it('warns once for more than the first column', () => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue();
    const { again } = draw({ fixedColumns: { left: 2 } });
    again({ fixedColumns: { left: 3 } });
    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('`fixedColumns` fixes the first column only'));
  });
});

describe('native Table with its first column fixed: a control under it that takes focus', () => {
  /** Four columns of 200, a button in each cell: 795 across, the first held to 195. */
  const columns: ColumnConfig[] = ['part', 'small', 'large', 'huge'].map(key => ({
    key,
    label: key,
    width: 200 / factor,
    render: () => <button type="button">{key}</button>,
  }));
  const buttonIn = (row: string, name: string | RegExp) => within(screen.getByTestId(row)).getByRole('button', { name });
  const focusOn = (name: string | RegExp, row = 'table-row-0') => fireEvent.focusIn(buttonIn(row, name));
  const clear = () => styleOf(screen.getByTestId('table-scroll')).getPropertyValue('scroll-padding-inline-start');
  /** Every offset the scroller is asked for from here on. */
  const asked = () => {
    const offsets: number[] = [];
    vi.spyOn(Element.prototype, 'scrollLeft', 'set').mockImplementation(to => void offsets.push(to));
    return offsets;
  };

  it.each(['ios', 'android'])('is brought out beside it on %s, and one in sight stays where it is', (os) => {
    runOn(os);
    draw({ columns });
    const offsets = asked();
    scrollTo(300);
    focusOn('huge');
    focusOn('part');
    expect(offsets).toEqual([]);
    // It starts 200 past the first column: 100 of it are under the held one.
    focusOn('large');
    scrollTo(200);
    focusOn('small');
    expect(offsets).toEqual([200, 0]);
  });

  it('is brought out past the checkbox column, in the header too', () => {
    runOn('ios');
    draw({ columns, selectable: true, sortable: true });
    const offsets = asked();
    scrollTo(300);
    focusOn(/^Sort by small/, 'table-header');
    expect(offsets).toEqual([TABLE_CHECKBOX_COLUMN_WIDTH * factor]);
  });

  it('moves nothing in a table that fits', () => {
    runOn('ios');
    draw({ columns }, 900);
    const offsets = asked();
    focusOn('small');
    expect(offsets).toEqual([]);
  });

  const rightToLeft = () => vi.spyOn(window, 'getComputedStyle').mockReturnValue({ direction: 'rtl' } as CSSStyleDeclaration);

  it('is left alone by a browser in a table of sections with no fixed column', () => {
    draw({ columns, data: undefined, sections: [{ key: 'in', data: [drawer] }], fixedColumns: undefined });
    const offsets = asked();
    // It starts at 95 of the 390 shown: a column held 195 wide would cover it.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function box(this: Element) {
      return this.textContent === 'small' ? new DOMRect(95, 0, 64, 40) : new DOMRect(0, 0, 390, 200);
    });
    fireEvent.keyDown(document.body, { key: 'Tab' });
    fireEvent.focusIn(within(screen.getByTestId('table-scroll')).getByRole('button', { name: 'small' }));
    expect(offsets).toEqual([]);
    expect(clear()).toBe('');
  });

  it('is not listened for by a browser right to left, where no column is held', () => {
    rightToLeft();
    const heard = vi.spyOn(window, 'addEventListener');
    draw({ columns });
    expect(heard.mock.calls.map(([type]) => type)).not.toContain('keydown');
  });

  it('is brought out by a browser when only a part of it is under the column, while a key is down', () => {
    draw({ columns });
    const offsets = asked();
    vi.spyOn(Element.prototype, 'scrollLeft', 'get').mockReturnValue(300);
    const lefts: Record<string, number> = { part: 40, small: 95, large: 195, huge: 380 };
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function box(this: Element) {
      const left = lefts[this.textContent ?? ''];
      return left === undefined ? new DOMRect(0, 0, 390, 200) : new DOMRect(left, 0, 64, 40);
    });
    focusOn('small');
    expect(offsets).toEqual([]);
    fireEvent.keyDown(document.body, { key: 'Tab' });
    focusOn('part');
    focusOn('large');
    expect(offsets).toEqual([]);
    focusOn('small');
    expect(offsets).toEqual([200]);
    // Right to left the column is not held, so nothing is under it.
    rightToLeft();
    fireEvent.focusIn(within(screen.getByTestId('table-row-0')).getByText('small'));
    fireEvent.focusIn(within(screen.getByTestId('table-row-0')).getByText('huge'));
    expect(offsets).toEqual([200]);
  });

  it('is brought out by a browser itself, told how wide the column is while the table scrolls', () => {
    const { again } = draw({ columns });
    expect(clear()).toBe('195px');
    measure(320);
    expect(clear()).toBe('160px');
    measure(900);
    expect(clear()).toBe('');
    measure(390);
    again({ columns, fixedColumns: undefined });
    expect(clear()).toBe('');
  });
});

describe('native Table offset', () => {
  const sections: TableSection[] = [{ key: 'inside', title: 'Inside', data: [drawer, shelf] }];
  const heading = () =>
    (childrenOf(within(screen.getByTestId('table-section-inside')).getByRole('columnheader'))[0] as HTMLElement).style.transform;

  it('is shared by a fixed column and the sections a scrolled table is given', () => {
    const { again } = draw();
    scrollTo(120);
    again({ data: undefined, sections });
    expect([heading(), moved('table-row-0')]).toEqual(['translateX(120px)', 'translateX(120px)']);
  });

  it('goes back to the end of what was drawn when the table widens, as the scroller does', () => {
    // Two shares of 20% and one of 550: 750 across at 500, 790 at 600.
    const columns = [
      { key: 'part', label: 'Part', width: '20%' },
      { key: 'small', label: 'Small', width: '20%' },
      { key: 'large', label: 'Large', width: 550 / factor },
    ];
    draw({ columns, data: undefined, sections, fixedColumns: undefined }, 500);
    scrollTo(250);
    expect(heading()).toBe('translateX(250px)');
    measure(600);
    // 750 were drawn, so the scroller stops at 150; the 790 drawn next would allow 190.
    expect(heading()).toBe('translateX(150px)');
  });
});

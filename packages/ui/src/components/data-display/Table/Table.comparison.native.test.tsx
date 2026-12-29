/**
 * The native `Table` as a comparison (FUT-9402): each new prop on its own,
 * what a screen reader says on a device and in a browser, and a table that
 * sets none of the props, which keeps the roles, names and looks it had.
 */
import { fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Table } from './Table.native';
import type { ColumnConfig, TableProps } from './Table.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

/** The platform the table believes it runs on: a browser unless a test says a phone. */
const platform = vi.hoisted(() => ({ os: 'web' }));
/** What each `View` was given: react-native-web drops `accessible` on its way to the page. */
const viewSpy = vi.hoisted(() => vi.fn<(props: Record<string, unknown>) => void>());

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const RealView = actual.View as unknown as React.ComponentType<Record<string, unknown>>;
  return {
    ...actual,
    View: React.forwardRef<unknown, Record<string, unknown>>((props, ref) => {
      viewSpy(props);
      return <RealView {...props} ref={ref} />;
    }),
    Platform: new Proxy(actual.Platform, {
      get: (target, key) => (key === 'OS' ? platform.os : Reflect.get(target, key)),
    }),
  };
});

afterEach(() => {
  platform.os = 'web';
  viewSpy.mockClear();
});

/** Makes the table believe it runs on a phone; `afterEach` puts it back in a browser. */
function runOnDevice() {
  platform.os = 'ios';
}

const theme = createUiTheme();

const COLUMNS: ColumnConfig[] = [
  { key: 'part', label: 'Part' },
  { key: 'small', label: 'Small', align: 'center' },
  { key: 'large', label: 'Large', align: 'center' },
];
const ROWS = [
  { id: 'a', part: 'Drawer', small: 1, large: 2 },
  { id: 'b', part: 'Shelf', small: 3, large: '' },
  { id: 'c', part: 'Door', small: 5, large: 6 },
];

const draw = (props: Partial<TableProps> = {}) =>
  render(
    <UiProvider theme={theme}>
      <Table emptyText="No parts" columns={COLUMNS} data={ROWS} {...props} />
    </UiProvider>,
  );

/** The columns with `key` given more config. */
const withColumn = (key: string, more: Partial<ColumnConfig>): ColumnConfig[] =>
  COLUMNS.map(column => (column.key === key ? { ...column, ...more } : column));

const cellsOf = (row: string): HTMLElement[] => Array.from(screen.getByTestId(row).children) as HTMLElement[];
const namesOf = (row: string) => cellsOf(row).map(cell => cell.getAttribute('aria-label'));
/** The test ids matching `pattern`, in the order drawn. */
const idsOf = (pattern: RegExp) => screen.getAllByTestId(pattern).map(element => element.getAttribute('data-testid'));
const styleOf = (element: Element | undefined) => window.getComputedStyle(element as Element);

const asColour = (value: string): string => {
  const probe = document.createElement('i');
  probe.style.backgroundColor = value;
  return probe.style.backgroundColor;
};
const HOVER = asColour(theme.palette.action.hover);
const groundOf = (element: Element | undefined) => {
  const ground = styleOf(element).backgroundColor;
  return ground === HOVER ? 'shaded' : 'bare';
};

describe('native Table as a comparison', () => {
  it('keeps the roles, names and looks of a table that sets none of the props', () => {
    draw();
    expect(cellsOf('table-row-0').map(cell => cell.getAttribute('role'))).toEqual(['cell', 'cell', 'cell']);
    expect(namesOf('table-row-0')).toEqual([null, null, null]);
    expect(cellsOf('table-row-0').map(groundOf)).toEqual(['bare', 'bare', 'bare']);
    expect(cellsOf('table-row-0').map(cell => styleOf(cell).alignSelf)).not.toContain('stretch');
    expect(screen.getByTestId('table-header-part').getAttribute('aria-label')).toBeNull();
  });

  it('keeps a plain table\'s device names: the column and the text', () => {
    runOnDevice();
    draw();
    expect(namesOf('table-row-0')).toEqual(['Part, Drawer', 'Small, 1', 'Large, 2']);
    // An empty cell names its column as it always did, not as a comparison's does.
    expect(namesOf('table-row-1')[2]).toBe('Large, ');
  });

  it('rowHeader makes the column\'s cells the headers of their rows', () => {
    draw({ columns: withColumn('part', { rowHeader: true }) });
    expect(cellsOf('table-row-1').map(cell => cell.getAttribute('role'))).toEqual(['rowheader', 'cell', 'cell']);
  });

  it('says the row, the column and the value of every cell on a device', () => {
    runOnDevice();
    draw({ columns: withColumn('part', { rowHeader: true }) });
    expect(namesOf('table-row-0')).toEqual(['Part, Drawer', 'Drawer, Small, 1', 'Drawer, Large, 2']);
    // An empty cell says where it is.
    expect(namesOf('table-row-1')[2]).toBe('Shelf, Large');
  });

  it('says a mark\'s cellLabel in place of what it draws', () => {
    runOnDevice();
    const mark = { cellLabel: (value: unknown) => (value === 1 ? 'Included' : undefined), render: () => <i /> };
    draw({ columns: withColumn('small', mark).map(column => (column.key === 'part' ? { ...column, rowHeader: true } : column)) });
    expect(namesOf('table-row-0')[1]).toBe('Drawer, Small, Included');
    // A mark with no words keeps no name: what it holds stays reachable.
    expect(namesOf('table-row-1')[1]).toBeNull();
  });

  it('gives a browser the cellLabel alone, whose roles say the row and the column', () => {
    draw({ columns: withColumn('small', { cellLabel: value => `${String(value)} units` }) });
    expect(namesOf('table-row-0')).toEqual([null, '1 units', null]);
  });

  it('header is drawn in place of the label, which stays the column\'s name', () => {
    draw({ columns: withColumn('large', { header: <i data-testid="head">Largest</i> }) });
    const cell = screen.getByRole('columnheader', { name: 'Large' });
    expect(within(cell).getByTestId('head').textContent).toBe('Largest');
    expect(cell.textContent).toBe('Largest');
  });

  it('a header of bare text is drawn as a label is', () => {
    draw({ columns: withColumn('large', { header: 'Largest' }) });
    expect(screen.getByText('Largest').style.fontWeight).toBe('500');
    expect(screen.getByText('Largest').style.cssText).toBe(screen.getByText('Small').style.cssText);
  });

  it('header sits inside a sortable column\'s button, which keeps its name and sorts', () => {
    const onSortChange = vi.fn();
    draw({ columns: withColumn('large', { header: <i>Largest</i> }), sortable: true, onSortChange });
    const button = screen.getByTestId('table-header-large');
    expect(button.getAttribute('aria-label')).toContain('Sort by Large');
    expect(button.textContent).toContain('Largest');
    fireEvent.click(button);
    expect(onSortChange).toHaveBeenCalledWith('large', 'asc');
  });

  it('shaded grounds the header and every cell of its column, as tall as the row, and no other', () => {
    draw({ columns: withColumn('small', { shaded: true }) });
    for (const row of ['table-row-0', 'table-row-1']) expect(cellsOf(row).map(groundOf)).toEqual(['bare', 'shaded', 'bare']);
    expect(groundOf(screen.getByTestId('table-header-small'))).toBe('shaded');
    expect(groundOf(screen.getByTestId('table-header-large'))).toBe('bare');
    expect(styleOf(cellsOf('table-row-0')[1]).alignSelf).toBe('stretch');
  });

  it('verticalAlign places the column\'s cells, header included', () => {
    draw({ columns: withColumn('small', { verticalAlign: 'top' }) });
    expect(styleOf(cellsOf('table-row-0')[1]).alignItems).toBe('flex-start');
    expect(styleOf(screen.getByTestId('table-header-small')).alignItems).toBe('flex-start');
    expect(styleOf(cellsOf('table-row-0')[2]).alignItems).toBe('center');
    // Placing a column does not shade it.
    expect(groundOf(cellsOf('table-row-0')[1])).toBe('bare');
  });

  it('holds what a comparison\'s cells show to their columns, so a long word breaks inside', () => {
    const held = () =>
      [screen.getByTestId('table-header-small'), cellsOf('table-row-0')[1]].map(cell => {
        const { flexShrink, minWidth } = styleOf(cell?.firstElementChild ?? undefined);
        return flexShrink === '1' && minWidth === '0px';
      });
    const { unmount } = draw();
    expect(held()).toEqual([false, false]);
    unmount();
    draw({ columns: withColumn('part', { rowHeader: true }) });
    expect(held()).toEqual([true, true]);
  });

  it('headerVerticalAlign places the header alone', () => {
    draw({ columns: withColumn('small', { headerVerticalAlign: 'bottom' }) });
    expect(styleOf(screen.getByTestId('table-header-small')).alignItems).toBe('flex-end');
    expect(styleOf(cellsOf('table-row-0')[1]).alignItems).toBe('center');
  });

  it('rowTestId names each row, and one it returns nothing for keeps the table\'s', () => {
    draw({ rowTestId: (row, index) => (index === 1 ? undefined : `part-${String(row.id)}`) });
    expect(screen.getByTestId('part-a').textContent).toContain('Drawer');
    expect(screen.getByTestId('table-row-1').textContent).toContain('Shelf');
    expect(idsOf(/^(table-row-\d+|part-\w)$/)).toEqual(['part-a', 'table-row-1', 'part-c']);
  });

  it('plain draws a 2px rule under a header with no fill', () => {
    draw({ variant: 'plain' });
    const header = screen.getByTestId('table-header-part').parentElement as HTMLElement;
    expect(styleOf(header).borderBottomWidth).toBe('2px');
    expect(styleOf(header).backgroundColor).toMatch(/^(rgba\(0, 0, 0, 0(\.0+)?\)|transparent)?$/);
    expect(styleOf(screen.getByTestId('table-row-0')).borderBottomWidth).toBe('1px');
  });
});

describe('native Table sections', () => {
  const SECTIONS: TableProps['sections'] = [
    { key: 'inside', title: 'Inside', data: ROWS.slice(0, 2) },
    { key: 'none', title: 'Nothing here', data: [] },
    { key: 'outside', data: ROWS.slice(2) },
  ];

  it('draws each section\'s rows under its heading, and counts their index across the sections', () => {
    draw({ data: undefined, sections: SECTIONS });
    expect(within(screen.getByTestId('table-section-inside')).getByRole('columnheader').textContent).toBe('Inside');
    expect(screen.getByTestId('table-row-1').textContent).toContain('Shelf');
    expect(screen.getByTestId('table-row-2').textContent).toContain('Door');
  });

  it('writes the heading in the muted ink', () => {
    draw({ data: undefined, sections: [{ key: 'one', title: 'One', data: ROWS }] });
    expect(styleOf(screen.getByText('One')).color).toBe(asColour(theme.palette.text.secondary));
  });

  it('is a heading a device can jump to', () => {
    runOnDevice();
    draw({ data: undefined, sections: SECTIONS });
    expect(within(screen.getByTestId('table-section-inside')).getByRole('heading').textContent).toBe('Inside');
  });

  it('is one element on a device when it is words, and leaves what a node holds reachable', () => {
    runOnDevice();
    const sections = [
      { key: 'words', title: 'Inside', data: [{ id: 'a', part: 'Drawer' }] },
      { key: 'node', title: <button type="button">Outside</button>, data: [{ id: 'b', part: 'Shelf' }] },
    ];
    draw({ data: undefined, sections });
    const headings = viewSpy.mock.calls.map(([props]) => props).filter(props => props.role === 'heading');
    expect(headings.slice(-2).map(props => props.accessible)).toEqual([true, undefined]);
  });

  it('draws nothing for a section with no rows, and no heading for one with no title', () => {
    draw({ data: undefined, sections: SECTIONS });
    expect(idsOf(/^table-(section-\w+|row-\d+)$/)).toEqual(['table-section-inside', 'table-row-0', 'table-row-1', 'table-row-2']);
  });

  it('starts the stripe again in each section, its heading counted', () => {
    draw({ data: undefined, sections: SECTIONS, variant: 'striped' });
    expect(['table-row-0', 'table-row-1', 'table-row-2'].map(id => groundOf(screen.getByTestId(id)))).toEqual(['shaded', 'bare', 'bare']);
  });

  it('wins over data, and selects every section\'s rows at once', () => {
    const onSelectionChange = vi.fn();
    draw({ data: [{ id: 'z', part: 'Elsewhere' }], sections: SECTIONS, selectable: true, onSelectionChange });
    expect(screen.getAllByTestId(/^table-row-\d+$/).map(row => row.textContent)).toEqual(['Drawer12', 'Shelf3', 'Door56']);
    fireEvent.click(screen.getByRole('checkbox', { name: 'select all' }));
    expect(onSelectionChange).toHaveBeenCalledWith(['a', 'b', 'c']);
  });

  it('is empty when no section has a row', () => {
    draw({ data: undefined, sections: [{ key: 'none', title: 'Nothing here', data: [] }] });
    expect(screen.getByText('No parts')).toBeTruthy();
  });

  it('draws every row under virtualScrolling', () => {
    const many = Array.from({ length: 60 }, (_, id) => ({ id, part: `Part ${id}` }));
    draw({ data: undefined, sections: [{ key: 'all', title: 'All', data: many }], virtualScrolling: true, containerHeight: 200 });
    expect(screen.getAllByText(/^Part \d+$/)).toHaveLength(60);
  });
});

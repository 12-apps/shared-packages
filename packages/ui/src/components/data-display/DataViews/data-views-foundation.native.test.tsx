import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PT_BR_DATA_VIEWS_COPY } from '../../../pt-BR.data-display';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { memoryStorage, type UiStorage } from '../../utility/Storage/Storage.base';
import { StorageProvider } from '../../utility/Storage/Storage.native';

import { DataViewsCopyProvider } from './data-views-copy-context';
import { useNativeColumnBuilders } from './data-views-columns.native';
import { GridGlyph, RowsGlyph, TableGlyph, glyphPaint } from './data-views-glyphs.native';
import { BulkActions, buildGridColumns, buildRowActionsColumn, cardGridColumns } from './data-views-grid-helpers.native';
import { DataViewsLayoutProvider, DataViewsZoomSlider, useDataViewsLayout } from './data-views-layout-context.native';
import { LAYOUT_STORAGE_KEY } from './data-views-layout.core';
import { DataViewsPagination } from './data-views-pagination.native';
import { PinnedSlot, pinnedMarkOf } from './data-views-pinned-slot.native';
import { DataViewsScopeTabs } from './data-views-scopes.native';
import { stickyGridHeader, stickyToolbarProps } from './data-views-sticky-head.native';
import { stillNodeOf, useStillAnchor } from './data-views-still-anchor.native';
import type { DataViewColumn, RowAction } from './data-views-types';

/** THE NATIVE DATAVIEWS FOUNDATION: the web's layout state, glyphs, helpers, scopes, pagination and pinned slot. */

function Host({ children, theme = createUiTheme() }: { children: React.ReactNode; theme?: UiTheme }): React.JSX.Element {
  return (
    <UiProvider theme={theme}>
      <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>{children}</DataViewsCopyProvider>
    </UiProvider>
  );
}

/** The colour a node is painted with, as the browser normalises it. */
function written(colour: string): string {
  const probe = document.createElement('div');
  probe.style.backgroundColor = colour;
  return probe.style.backgroundColor;
}

/** Puts jsdom's window at `width`, as react-native-web reads it. */
function windowIs(width: number): void {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  fireEvent(window, new Event('resize'));
}

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(document.documentElement, 'clientWidth');
  fireEvent(window, new Event('resize'));
});

function LayoutProbe(): React.JSX.Element {
  const { layout, setLayout } = useDataViewsLayout();
  return (
    <button type="button" data-testid="probe" onClick={() => setLayout('cards')}>
      {layout}
    </button>
  );
}

describe('DataViewsLayoutProvider (native)', () => {
  const tree = (store: UiStorage, props: Partial<React.ComponentProps<typeof DataViewsLayoutProvider>> = {}) => (
    <Host>
      <StorageProvider binding={store}>
        <DataViewsLayoutProvider canUseCards {...props}>
          <LayoutProbe />
          <DataViewsZoomSlider testIdPrefix="dv" />
        </DataViewsLayoutProvider>
      </StorageProvider>
    </Host>
  );

  it('remembers the chosen layout in the bound store, so a remount opens on it', () => {
    const store = memoryStorage();
    const first = render(tree(store));
    expect(screen.getByTestId('probe')).toHaveTextContent('table');
    fireEvent.click(screen.getByTestId('probe'));
    expect(screen.getByTestId('probe')).toHaveTextContent('cards');
    expect(store.getItem(LAYOUT_STORAGE_KEY)).toBe('cards');
    first.unmount();
    render(tree(store));
    expect(screen.getByTestId('probe')).toHaveTextContent('cards');
  });

  it('pins a remembered layout this table cannot draw to one it can', () => {
    const store = memoryStorage();
    store.setItem(LAYOUT_STORAGE_KEY, 'board');
    render(tree(store));
    expect(screen.getByTestId('probe')).toHaveTextContent('table');
  });

  it('a saved view’s layout wins over the remembered one without overwriting it', () => {
    const store = memoryStorage();
    store.setItem(LAYOUT_STORAGE_KEY, 'table');
    render(tree(store, { viewLayout: 'cards' }));
    expect(screen.getByTestId('probe')).toHaveTextContent('cards');
    expect(store.getItem(LAYOUT_STORAGE_KEY)).toBe('table');
  });

  it('shows the card-size slider only in a card-based layout, named as the web’s', () => {
    windowIs(1024);
    render(tree(memoryStorage()));
    expect(screen.queryByTestId('dv-card-zoom')).toBeNull();
    fireEvent.click(screen.getByTestId('probe'));
    expect(screen.getByTestId('dv-card-zoom')).toBeInTheDocument();
    expect(screen.getByLabelText(PT_BR_DATA_VIEWS_COPY.display.cardZoom)).toBeInTheDocument();
  });

  it('hides the slider below sm, where the cards are one column at any size', () => {
    windowIs(390);
    const store = memoryStorage();
    store.setItem(LAYOUT_STORAGE_KEY, 'cards');
    render(tree(store));
    expect(screen.getByTestId('probe')).toHaveTextContent('cards');
    expect(screen.queryByTestId('dv-card-zoom')).toBeNull();
  });
});

describe('the layout glyphs (native)', () => {
  const theme = createUiTheme();

  it('paints the chosen setting in the accent and the rest in the disabled ink', () => {
    expect(glyphPaint(theme, true)).toEqual({ bg: 'primary' });
    expect(glyphPaint(theme, false)).toEqual({ tint: { color: 'text', alpha: 0.26 } });
    expect(glyphPaint(createUiTheme({ mode: 'dark' }), false).tint?.alpha).toBe(0.3);
  });

  it('draws in a 32 × 24 frame at the theme’s density', () => {
    render(
      <Host theme={createUiTheme({ density: 1.25 })}>
        <RowsGlyph gap={5} active testID="rows" />
      </Host>,
    );
    const frame = screen.getByTestId('rows');
    expect(frame.style.width).toBe('40px');
    expect(frame.style.height).toBe('30px');
    expect((frame.firstElementChild as HTMLElement).style.backgroundColor).toBe(written(theme.palette.primary.main));
  });

  it('draws the table as three rows of three and a cards grid as two rows of n', () => {
    render(
      <Host>
        <TableGlyph active={false} testID="table" />
        <GridGlyph n={4} active testID="grid" />
      </Host>,
    );
    const table = screen.getByTestId('table');
    expect(table.children).toHaveLength(3);
    expect((table.children[1] as HTMLElement).style.opacity).toBe('0.55');
    const grid = screen.getByTestId('grid');
    expect(grid.children).toHaveLength(2);
    expect(grid.children[0]?.children).toHaveLength(4);
  });
});

type Row = { id: number; name: string } & Record<string, unknown>;

describe('the grid helpers (native)', () => {
  const columns: DataViewColumn<Row>[] = [
    { id: 'name', header: 'Nome' },
    { id: 'id', header: 'Código' },
    { id: 'actions', header: '', type: 'actions', hideable: false },
  ];

  it('applies visibility and lets every non-actions cell open the row', () => {
    const open = vi.fn();
    const built = buildGridColumns(columns, ['name'], open);
    expect(built.map((col) => col.hidden)).toEqual([false, true, false]);
    expect(built[0]?.onCellClick).toBe(open);
    expect(built[2]?.onCellClick).toBeUndefined();
    expect(buildGridColumns(columns, ['name'], undefined)[0]?.onCellClick).toBeUndefined();
  });

  it('builds the kebab column at 44 design px, 72 with a leading slot, its menu named for the row', () => {
    const actions: RowAction<Row>[] = [{ id: 'del', label: 'Excluir', onSelect: vi.fn() }];
    const column = buildRowActionsColumn<Row>({ rowActions: actions, testIdPrefix: 'dv', getRowId: (row) => row.id });
    expect(column.width).toBe(44);
    expect(buildRowActionsColumn<Row>({ rowActions: actions, testIdPrefix: 'dv', getRowId: (row) => row.id, leading: () => null }).width).toBe(72);
    render(<Host>{column.cell?.({ value: undefined, row: { id: 7, name: 'A' }, rowIndex: 0, col: column })}</Host>);
    expect(screen.getByTestId('dv-actions-7')).toHaveAccessibleName(PT_BR_DATA_VIEWS_COPY.grid.rowActions);
  });

  it('hands the same column builders on every render', () => {
    const seen: unknown[] = [];
    function Probe(): null {
      seen.push(useNativeColumnBuilders());
      return null;
    }
    const { rerender } = render(<Probe />);
    rerender(<Probe />);
    expect(seen[0]).toBe(seen[1]);
  });

  it('shows the bulk control only with a selection, counting it', () => {
    const actions: RowAction<Row>[] = [{ id: 'del', label: 'Excluir', onSelect: vi.fn() }];
    const props = { rowActions: actions, bulkActions: undefined, clearSelection: vi.fn(), testIdPrefix: 'dv' };
    const { rerender } = render(<Host><BulkActions {...props} selectedRows={[]} /></Host>);
    expect(screen.queryByTestId('dv-bulk-actions')).toBeNull();
    rerender(<Host><BulkActions {...props} selectedRows={[{ id: 1, name: 'A' }, { id: 2, name: 'B' }]} /></Host>);
    expect(screen.getByTestId('dv-bulk-actions')).toHaveTextContent(PT_BR_DATA_VIEWS_COPY.grid.bulkActions(2));
  });

  it('counts the card columns as auto-fill does, one below sm', () => {
    expect(cardGridColumns(390, 160, 16)).toBe(1);
    expect(cardGridColumns(600, 160, 16)).toBe(3);
    expect(cardGridColumns(1024, 240, 16)).toBe(4);
    expect(cardGridColumns(700, 900, 16)).toBe(1);
  });
});

describe('DataViewsScopeTabs (native)', () => {
  const scopes = [
    { id: 'all', label: 'Todas' },
    { id: 'open', label: 'Abertas' },
  ];

  it('draws a named tab list whose tabs say their count once, and selects on a tap', () => {
    const onChange = vi.fn();
    render(
      <Host>
        <DataViewsScopeTabs scopes={scopes} value="open" counts={{ open: 3 }} onChange={onChange} testIdPrefix="dv" />
      </Host>,
    );
    expect(screen.getByRole('tablist')).toHaveAccessibleName(PT_BR_DATA_VIEWS_COPY.filters.scopesLabel);
    expect(screen.getByTestId('dv-scope-open')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('dv-scope-all')).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByTestId('dv-scope-count-open')).toHaveTextContent('3');
    expect(screen.queryByTestId('dv-scope-count-all')).toBeNull();
    fireEvent.click(screen.getByTestId('dv-scope-all'));
    expect(onChange).toHaveBeenCalledWith('all');
  });

  it('draws nothing without scopes', () => {
    const { container } = render(
      <Host>
        <DataViewsScopeTabs scopes={[]} value={undefined} onChange={vi.fn()} testIdPrefix="dv" />
      </Host>,
    );
    expect(container.querySelector('[role="tablist"]')).toBeNull();
  });
});

describe('DataViewsPagination (native)', () => {
  const controller = { serverMode: true, serverPage: 1, serverPageCount: 3, changePage: vi.fn() };

  it('shows only for a server table with more than one page, and turns the page', () => {
    const { rerender } = render(<Host><DataViewsPagination c={{ ...controller, serverMode: false }} testIdPrefix="dv" /></Host>);
    expect(screen.queryByTestId('dv-pagination')).toBeNull();
    rerender(<Host><DataViewsPagination c={{ ...controller, serverPageCount: 1 }} testIdPrefix="dv" /></Host>);
    expect(screen.queryByTestId('dv-pagination')).toBeNull();
    rerender(<Host><DataViewsPagination c={controller} testIdPrefix="dv" /></Host>);
    expect(screen.getByTestId('dv-pagination')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /2/ }));
    expect(controller.changePage).toHaveBeenCalledWith(2);
  });
});

describe('PinnedSlot (native)', () => {
  it('lays the accent and a veil that takes no touches over a pinned record, with its label', () => {
    render(
      <Host>
        <PinnedSlot pinned label="Fixado" testID="slot">
          <button type="button">Abrir</button>
        </PinnedSlot>
      </Host>,
    );
    expect(screen.getByTestId('slot-pinned-label')).toHaveTextContent('Fixado');
    expect(screen.getByTestId('slot-pinned-accent')).toBeInTheDocument();
    expect(screen.getByTestId('slot-pinned-veil')).toHaveStyle({ pointerEvents: 'none' });
  });

  it('is a plain wrapper when not pinned', () => {
    render(
      <Host>
        <PinnedSlot pinned={false} testID="slot">
          <span>A</span>
        </PinnedSlot>
      </Host>,
    );
    expect(screen.queryByTestId('slot-pinned-veil')).toBeNull();
    expect(pinnedMarkOf(undefined, 'x')).toBeUndefined();
    expect(pinnedMarkOf({ id: 1 }, 'x')).toEqual({ row: { id: 1 }, label: 'x' });
  });
});

describe('the sticky head and the still anchor (native)', () => {
  it('maps stickyToolbar to the ScrollView’s pinned first child and the grid’s sticky header', () => {
    expect(stickyToolbarProps(true)).toEqual({ stickyHeaderIndices: [0] });
    expect(stickyToolbarProps(false)).toEqual({});
    expect(stickyGridHeader(false)).toEqual({ stickyHeader: false });
  });

  it('hangs the popover from the box the trigger had when it opened, not where it moves', () => {
    let box = { x: 10, y: 20, width: 30, height: 40 };
    const trigger = { measureInWindow: (done: (x: number, y: number, w: number, h: number) => void) => done(box.x, box.y, box.width, box.height) };
    const seen: Array<ReturnType<typeof useStillAnchor>> = [];
    function Probe(): null {
      seen.push(useStillAnchor());
      return null;
    }
    const { rerender } = render(<Probe />);
    act(() => seen.at(-1)?.open(trigger));
    box = { x: 99, y: 20, width: 30, height: 40 };
    rerender(<Probe />);
    const anchored = seen.at(-1)?.popoverProps;
    expect(anchored?.open).toBe(true);
    const read = vi.fn();
    anchored?.anchorEl?.measureInWindow?.(read);
    expect(read).toHaveBeenCalledWith(10, 20, 30, 40);
    act(() => seen.at(-1)?.close());
    expect(seen.at(-1)?.popoverProps.anchorEl).toBeNull();
    const frozen = vi.fn();
    stillNodeOf({ x: 1, y: 2, width: 3, height: 4 }).measureInWindow?.(frozen);
    expect(frozen).toHaveBeenCalledWith(1, 2, 3, 4);
  });
});

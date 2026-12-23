/**
 * The native DataGrid's header and expand controls, for a hand and a screen reader (FUT-7813 R1).
 *
 * R1-C2: `aria-sort` reaches only the web, so a device's reader must hear the
 * direction in the sort button's own name. R1-U1: the sort button and the
 * expand chevron were drawn smaller than the 40 px tap floor. R2-U1: the
 * floor must fit inside the header's and the row's own height, never grow them.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EN_US_DATA_GRID_COPY } from '../../../en-US.data-display';
import { TAP_FLOOR_PX } from '../../../platform/tap-reach';
import { PT_BR_DATA_GRID_COPY } from '../../../pt-BR.data-display';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

import { GRID_HEADER_HEIGHT, GRID_ROW_HEIGHT } from './DataGrid.metrics';
import { DataGrid } from './DataGrid.native';
import type { DataGridCopy } from '../../../copy';
import type { DataGridProps, GridColumn } from './DataGrid.types.native';

type Pressed = { style?: unknown; hitSlop?: unknown };
const pressables: Record<string, Pressed> = {};

vi.mock('react-native', async importOriginal => {
  const actual = await importOriginal<typeof import('react-native')>();
  return {
    ...actual,
    Pressable: React.forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
      if (typeof props.testID === 'string') pressables[props.testID] = { style: props.style, hitSlop: props.hitSlop };
      return React.createElement(actual.Pressable as React.ElementType, { ...props, ref });
    }),
  };
});

afterEach(() => {
  for (const key of Object.keys(pressables)) delete pressables[key];
});

type Row = { id: string; name: string };
const nameColumn: GridColumn<Row> = { id: 'name', header: 'Nome', accessor: 'name', enableSort: true };
const columns: GridColumn<Row>[] = [nameColumn];
const rows: Row[] = [
  { id: 'a', name: 'Pastel' },
  { id: 'b', name: 'Coxinha' },
];

const draw = (props: Partial<DataGridProps<Row>> = {}, copy: DataGridCopy = PT_BR_DATA_GRID_COPY, factor = 1) => {
  const theme = createUiTheme(factor === 1 ? {} : { density: factor });
  render(
    <UiProvider theme={theme}>
      <DataGrid<Row> rows={rows} columns={columns} emptyText="Nada aqui" copy={copy} {...props} />
    </UiProvider>,
  );
  return theme;
};

const labelOf = (testID: string) => screen.getByTestId(testID).getAttribute('aria-label');

/** The press area along one axis: the drawn size (or its floor), plus what `hitSlop` reaches on both sides. */
const reach = (pressed: Pressed | undefined, axis: 'height' | 'width'): number => {
  if (!pressed) throw new Error('the control was never drawn as a Pressable');
  const style = (pressed.style ?? {}) as Record<string, number | undefined>;
  const drawn = Math.max(style[axis] ?? 0, style[axis === 'height' ? 'minHeight' : 'minWidth'] ?? 0);
  const slop = (pressed.hitSlop ?? {}) as Record<string, number | undefined>;
  const [before, after] = axis === 'height' ? [slop.top, slop.bottom] : [slop.left, slop.right];
  return drawn + (before ?? 0) + (after ?? 0);
};

describe('DataGrid (native) — a sort a device reader hears', () => {
  it('says the sort direction in the sort button name, in pt-BR', () => {
    draw({ sorting: { mode: 'client' } });
    const id = 'datagrid-header-name-sort';
    expect(labelOf(id)).toBe('Ordenar por Nome, sem ordenação');
    fireEvent.click(screen.getByTestId(id));
    expect(labelOf(id)).toBe('Ordenar por Nome, ordem crescente');
    fireEvent.click(screen.getByTestId(id));
    expect(labelOf(id)).toBe('Ordenar por Nome, ordem decrescente');
  });

  it('carries the direction after a column ariaLabel too, in en-US', () => {
    draw(
      { sorting: { mode: 'client', defaultSortBy: [{ id: 'name', dir: 'desc' }] }, columns: [{ ...nameColumn, ariaLabel: 'Product name' }] },
      EN_US_DATA_GRID_COPY,
    );
    expect(labelOf('datagrid-header-name-sort')).toBe('Product name, sorted descending');
  });

  it('takes the words a host copy leaves out from the shipped pack in its own language', () => {
    const { sortedAscending: _a, sortedDescending: _d, notSorted: _n, ...ptBr } = PT_BR_DATA_GRID_COPY;
    draw({ sorting: { mode: 'client' } }, ptBr);
    expect(labelOf('datagrid-header-name-sort')).toBe('Ordenar por Nome, sem ordenação');
    fireEvent.click(screen.getByTestId('datagrid-header-name-sort'));
    expect(labelOf('datagrid-header-name-sort')).toBe('Ordenar por Nome, ordem crescente');
  });

  it('falls back to the English words for a host copy in a language the lib does not ship', () => {
    const own: DataGridCopy = { ...EN_US_DATA_GRID_COPY, sortBy: header => `Trier par ${header}`, notSorted: undefined };
    draw({ sorting: { mode: 'client' } }, { ...own, sortedAscending: undefined, sortedDescending: 'ordre décroissant' });
    expect(labelOf('datagrid-header-name-sort')).toBe('Trier par Nome, not sorted');
    fireEvent.click(screen.getByTestId('datagrid-header-name-sort'));
    expect(labelOf('datagrid-header-name-sort')).toBe('Trier par Nome, sorted ascending');
    fireEvent.click(screen.getByTestId('datagrid-header-name-sort'));
    expect(labelOf('datagrid-header-name-sort')).toBe('Trier par Nome, ordre décroissant');
  });
});

describe('DataGrid (native) — controls a finger can hit', () => {
  const features = { sorting: { mode: 'client' as const }, expansion: { render: () => null } };

  it('gives the sort button and the expand chevron a tap area of at least 40 px', () => {
    const theme = draw(features);
    const floor = TAP_FLOOR_PX * theme.density.factor;
    for (const id of ['datagrid-header-name-sort', 'datagrid-row-0-expand']) {
      expect(reach(pressables[id], 'height')).toBeGreaterThanOrEqual(floor);
      expect(reach(pressables[id], 'width')).toBeGreaterThanOrEqual(floor);
    }
  });

  it('keeps both tap areas at the floor on a denser scale and on a row shorter than the floor', () => {
    const theme = draw({ ...features, rowHeight: 32 }, PT_BR_DATA_GRID_COPY, 1.2);
    const floor = TAP_FLOOR_PX * theme.density.factor;
    expect(theme.density.factor).toBe(1.2);
    for (const id of ['datagrid-header-name-sort', 'datagrid-row-0-expand']) {
      expect(reach(pressables[id], 'height')).toBeGreaterThanOrEqual(floor);
      expect(reach(pressables[id], 'width')).toBeGreaterThanOrEqual(floor);
    }
  });
});

/** A box's least height from its drawn styles alone: jsdom lays nothing out, and a text leaf counts as nothing. */
const leastHeight = (element: Element): number => {
  const style = getComputedStyle(element);
  const px = (value: string) => Number.parseFloat(value) || 0;
  const children = [...element.children].map(child => leastHeight(child));
  const content = style.flexDirection === 'row' ? Math.max(0, ...children) : children.reduce((sum, h) => sum + h, 0);
  const box =
    px(style.paddingTop) + px(style.paddingBottom) + px(style.borderTopWidth) + px(style.borderBottomWidth) + content;
  return Math.max(box, px(style.minHeight), px(style.height)) + px(style.marginTop) + px(style.marginBottom);
};

describe('DataGrid (native) — the tap floor fits inside the rows it sits in', () => {
  it('keeps the header at 56 and an expandable row at 52 at the default density', () => {
    draw({ sorting: { mode: 'client' }, expansion: { render: () => null }, selection: { mode: 'multi' } });
    expect(GRID_HEADER_HEIGHT).toBe(56);
    expect(GRID_ROW_HEIGHT).toBe(52);
    expect(leastHeight(screen.getByTestId('datagrid-header'))).toBe(56);
    expect(leastHeight(screen.getByTestId('datagrid-row-0'))).toBe(52);
  });
});

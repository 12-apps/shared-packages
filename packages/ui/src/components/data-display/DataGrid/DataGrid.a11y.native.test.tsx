/**
 * The native DataGrid's header and expand controls, for a hand and a screen reader (FUT-7813 R1).
 *
 * R1-C2: `aria-sort` reaches only the web, so a device's reader must hear the
 * direction in the sort button's own name. R1-U1: the sort button and the
 * expand chevron were drawn smaller than the 40 px tap floor.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EN_US_DATA_GRID_COPY } from '../../../en-US.data-display';
import { ICON_SIZES } from '../../../icons/Icon.types';
import { TAP_FLOOR_PX } from '../../../platform/tap-reach';
import { PT_BR_DATA_GRID_COPY } from '../../../pt-BR.data-display';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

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

/** The press area along one axis: the drawn size, or its floor, plus the reach on both sides. */
const reach = (pressed: Pressed | undefined, axis: 'minHeight' | 'minWidth', drawn = 0): number => {
  if (!pressed) throw new Error('the control was never drawn as a Pressable');
  const style = (pressed.style ?? {}) as Record<string, number | undefined>;
  const slop = typeof pressed.hitSlop === 'number' ? pressed.hitSlop : 0;
  return Math.max(style[axis] ?? 0, drawn) + 2 * slop;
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
});

describe('DataGrid (native) — controls a finger can hit', () => {
  it('gives the sort button and the expand chevron a tap area of at least 40 px', () => {
    const theme = draw({ sorting: { mode: 'client' }, expansion: { render: () => null } });
    const floor = TAP_FLOOR_PX * theme.density.factor;
    const sort = pressables['datagrid-header-name-sort'];
    expect(reach(sort, 'minHeight')).toBeGreaterThanOrEqual(floor);
    expect(reach(sort, 'minWidth')).toBeGreaterThanOrEqual(floor);
    const expand = pressables['datagrid-row-0-expand'];
    expect(reach(expand, 'minHeight', ICON_SIZES.md)).toBeGreaterThanOrEqual(floor);
    expect(reach(expand, 'minWidth', ICON_SIZES.md)).toBeGreaterThanOrEqual(floor);
  });

  it('keeps both tap areas at the floor on a denser scale', () => {
    const theme = draw({ sorting: { mode: 'client' }, expansion: { render: () => null } }, PT_BR_DATA_GRID_COPY, 1.2);
    const floor = TAP_FLOOR_PX * theme.density.factor;
    expect(theme.density.factor).not.toBe(1);
    expect(reach(pressables['datagrid-header-name-sort'], 'minHeight')).toBeGreaterThanOrEqual(floor);
    expect(reach(pressables['datagrid-row-0-expand'], 'minHeight', ICON_SIZES.md)).toBeGreaterThanOrEqual(floor);
  });
});

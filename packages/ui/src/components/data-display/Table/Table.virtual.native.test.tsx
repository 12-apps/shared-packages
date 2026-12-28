/**
 * The native `Table`'s virtual rows (FUT-7904): with `virtualScrolling` and a
 * numeric `containerHeight` the body is a `FlatList` that mounts only a
 * window, every row `rowHeight` tall; anything else draws every row.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import type { FlatListProps } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Table } from './Table.native';
import type { TableProps } from './Table.types.native';
import { TABLE_DENSITY_METRICS, TABLE_VIRTUAL_ROW_HEIGHT } from './Table.metrics';
import { TEXT_NUMERIC_LINE_HEIGHT } from '../../typography/Text/Text.metrics';
import { TABLE_OVERSCAN, virtualHeight } from './Table.virtual';
import { cellLines } from './TableParts.native';
import { windowFor } from '../../utility/VirtualList/VirtualList.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

type Row = Record<string, unknown>;
const flatLists = vi.hoisted(() => [] as Array<Record<string, unknown>>);
const scrollers = vi.hoisted(() => [] as Array<Record<string, unknown>>);
const texts = vi.hoisted(() => [] as Array<Record<string, unknown>>);
/** The reader's font scale, as the system's text size setting gives it. */
const reader = vi.hoisted(() => ({ fontScale: 1 }));

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  return {
    ...actual,
    useWindowDimensions: () => ({ ...actual.useWindowDimensions(), fontScale: reader.fontScale }),
    FlatList: forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
      flatLists.push(props);
      return createElement(actual.FlatList as React.ElementType, { ...props, ref });
    }),
    Text: forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
      texts.push(props);
      return createElement(actual.Text as React.ElementType, { ...props, ref });
    }),
    ScrollView: forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
      if (!props.horizontal) scrollers.push(props);
      return createElement(actual.ScrollView as React.ElementType, { ...props, ref });
    }),
  };
});

beforeEach(() => {
  flatLists.length = 0;
  scrollers.length = 0;
  texts.length = 0;
  reader.fontScale = 1;
});

const factor = createUiTheme().density.factor;
/** `overflow: 'hidden'` as react-native-web writes it on the element. */
const CLIPS = { overflowX: 'hidden', overflowY: 'hidden' };
/** A name that wraps to several lines in a narrow column. */
const LONG = 'Maria Aparecida dos Santos Oliveira';
/** Sets the reader's font scale; `beforeEach` puts it back to 1. */
function readAtFontScale(scale: number) {
  reader.fontScale = scale;
}

/** The props the last drawn Text holding `text` got. */
const drawnText = (text: string) => texts.filter((props) => props.children === text).pop();
/** The props the last drawn Text holding `LONG` got. */
const cellText = () => drawnText(LONG);
const lastList = () => flatLists[flatLists.length - 1] as unknown as FlatListProps<Row>;

const columns: TableProps['columns'] = [
  { key: 'name', label: 'Nome' },
  { key: 'qty', label: 'Qtd', align: 'right' },
];
/** The same columns with the text column centred, as a status or a count would be. */
const centred: TableProps['columns'] = [
  { key: 'name', label: 'Nome', align: 'center' },
  { key: 'qty', label: 'Qtd', align: 'right' },
];
const rows = (count: number): Row[] => Array.from({ length: count }, (_, index) => ({ id: index, name: `Linha ${index + 1}`, qty: index }));

const draw = (props: Partial<TableProps> = {}) =>
  render(
    <UiProvider>
      <Table emptyText="Nada aqui" columns={columns} data={rows(1000)} virtualScrolling containerHeight={400} {...props} />
    </UiProvider>,
  );

describe('native Table, virtual rows', () => {
  it('mounts a window of 1,000 rows, not all of them', () => {
    draw();
    expect(screen.getByText('Linha 1')).toBeTruthy();
    expect(screen.queryAllByText('Linha 1000')).toHaveLength(0);
    expect(screen.getAllByTestId(/^table-row-\d+$/).length).toBeLessThan(100);
  });

  it('places every row at rowHeight on the type scale, without measuring it', () => {
    draw({ rowHeight: 40 });
    expect(lastList().getItemLayout?.(null, 10)).toEqual({ length: 40 * factor, offset: 400 * factor, index: 10 });
    expect(screen.getByTestId('table-row-0')).toHaveStyle({ height: `${40 * factor}px` });
  });

  it('is 52 tall by default, and turns overscan into FlatList’s window', () => {
    draw({ overscan: 2 });
    const pitch = TABLE_VIRTUAL_ROW_HEIGHT * factor;
    const height = 400 * factor;
    expect(lastList()).toMatchObject(windowFor(height, Math.ceil(height / pitch), pitch, 2));
    draw();
    expect(lastList()).toMatchObject(windowFor(height, Math.ceil(height / pitch), pitch, TABLE_OVERSCAN));
  });

  it('keeps the header above the list, sorting and selecting inside the window', () => {
    const onSortChange = vi.fn();
    const onSelectionChange = vi.fn();
    draw({ sortable: true, onSortChange, selectable: true, onSelectionChange, selectedRows: [1] });
    expect(screen.getByTestId('table-header')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sort by Nome, not sorted' }));
    expect(onSortChange).toHaveBeenCalledWith('name', 'asc');
    expect(screen.getByTestId('table-row-1')).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByTestId('table-row-2-select'));
    expect(onSelectionChange).toHaveBeenCalledWith([1, 2]);
    expect(lastList().extraData).toEqual([1]);
  });

  it('draws a caller’s renderRow in the window, held to the row height', () => {
    draw({ renderRow: (row: Row) => <span key={String(row.id)}>{`custom ${String(row.name)}`}</span> });
    expect(screen.getByText('custom Linha 1')).toBeTruthy();
    expect(screen.queryAllByText('custom Linha 1000')).toHaveLength(0);
    // The list cell, not the caller's node, holds it: a taller row is clipped at the pitch.
    const cell = screen.getByText('custom Linha 1').parentElement;
    expect(cell).toHaveStyle({ height: `${TABLE_VIRTUAL_ROW_HEIGHT * factor}px`, ...CLIPS });
  });

  it('holds its own row to the pitch twice over: the list cell and the row both clip', () => {
    draw({ rowHeight: 40 });
    const row = screen.getByTestId('table-row-0');
    expect(row).toHaveStyle({ height: `${40 * factor}px`, ...CLIPS });
    expect(row.parentElement).toHaveStyle({ height: `${40 * factor}px`, ...CLIPS });
  });

  it('ends a long cell in an ellipsis on the lines that fit the row, never cut mid-line', () => {
    const long = rows(3).map((row) => ({ ...row, name: LONG }));
    const { unmount } = draw({ data: long });
    expect(cellText()).toMatchObject({ numberOfLines: 1, ellipsizeMode: 'tail' });
    unmount();
    // cellText() reads the last Text drawn, so from here on it is this second table's.
    draw({ data: long, rowHeight: 120 });
    const lines = cellLines(createUiTheme(), 'normal', 120 * factor);
    expect(lines).toBeGreaterThan(1);
    expect(cellText()).toMatchObject({ numberOfLines: lines, ellipsizeMode: 'tail' });
  });

  it('counts the reader’s font scale in the lines that fit, and caps it so one line always fits the row (FUT-8555)', () => {
    const theme = createUiTheme();
    const { cellPadding, fontSize } = TABLE_DENSITY_METRICS.normal;
    const height = 120 * factor;
    const room = height - 2 * cellPadding[0] * factor - 1;
    // Twice the text size fits half the lines.
    expect(cellLines(theme, 'normal', height, 2)).toBe(Math.max(1, Math.floor(room / (fontSize * TEXT_NUMERIC_LINE_HEIGHT * 2))));
    expect(cellLines(theme, 'normal', height, 2)).toBeLessThan(cellLines(theme, 'normal', height) ?? 0);
    // At a scale where not one line fits the 52 row, the text grows only as far as one line fits.
    readAtFontScale(3);
    const long = rows(3).map((row) => ({ ...row, name: LONG, qty: 'R$ 1004,90' }));
    draw({ data: long });
    const cap = (TABLE_VIRTUAL_ROW_HEIGHT * factor - 2 * cellPadding[0] * factor - 1) / (fontSize * TEXT_NUMERIC_LINE_HEIGHT);
    expect(cap).toBeLessThan(3);
    expect(cellText()).toMatchObject({ numberOfLines: 1 });
    expect(cellText()?.maxFontSizeMultiplier).toBeCloseTo(Math.max(1, cap));
    expect(drawnText('R$ 1004,90')?.maxFontSizeMultiplier).toBeCloseTo(Math.max(1, cap));
  });

  it('keeps an amount or a number whole in a virtual row: no ellipsis, it wraps instead', () => {
    const money = 'R$ 1004,90';
    const amounts = rows(3).map((row) => ({ ...row, name: 4321, qty: money }));
    draw({ data: amounts });
    // The right-aligned column's money string and a plain number in a text column.
    expect(drawnText(money)).toMatchObject({ children: money });
    expect(drawnText(money)?.numberOfLines).toBeUndefined();
    expect(drawnText('4321')).toMatchObject({ children: '4321' });
    expect(drawnText('4321')?.numberOfLines).toBeUndefined();
    expect(screen.getAllByText(money).length).toBeGreaterThan(0);
  });

  it('keeps a centre-aligned text value whole in a virtual row: no ellipsis, it wraps instead', () => {
    draw({ columns: centred, data: rows(3).map((row) => ({ ...row, name: LONG })) });
    expect(cellText()).toMatchObject({ children: LONG });
    expect(cellText()?.numberOfLines).toBeUndefined();
  });

  it('wraps a cell freely in a row that is not virtual', () => {
    draw({ data: rows(3).map((row) => ({ ...row, name: LONG })), virtualScrolling: false });
    expect(cellText()?.numberOfLines).toBeUndefined();
  });

  it('lets a row with no virtual window grow from the density’s minimum, unclipped', () => {
    draw({ data: rows(3), virtualScrolling: false });
    const row = screen.getByTestId('table-row-0');
    expect(row.style.height).toBe('');
    expect(row).not.toHaveStyle({ overflowX: 'hidden' });
  });

  it('shows the empty and loading states in place of the list', () => {
    const { unmount } = draw({ data: [], emptyText: 'Nada por aqui' });
    expect(screen.getByText('Nada por aqui')).toBeTruthy();
    expect(flatLists).toHaveLength(0);
    unmount();
    draw({ loading: true });
    expect(screen.getByTestId('table-loading')).toBeTruthy();
    expect(flatLists).toHaveLength(0);
  });

  it.each<[string, Partial<TableProps>]>([
    ['a string containerHeight', { containerHeight: '400px' }],
    ['a rowHeight of 0', { rowHeight: 0 }],
    ['virtualScrolling off', { virtualScrolling: false }],
  ])('draws every row with %s, as the web does', (_name, props) => {
    draw({ data: rows(30), ...props });
    expect(flatLists).toHaveLength(0);
    expect(screen.getByText('Linha 30')).toBeTruthy();
  });

  it('gives virtualScrolling with no containerHeight a 400 scroller, every row drawn', () => {
    draw({ data: rows(30), containerHeight: undefined });
    expect(flatLists).toHaveLength(0);
    expect(scrollers[scrollers.length - 1]?.style).toMatchObject({ height: 400 * factor });
  });
});

describe('virtualHeight, the rule both renderers read', () => {
  it.each<[Parameters<typeof virtualHeight>[0], number | undefined]>([
    [{ virtualScrolling: true, containerHeight: 300 }, 300],
    [{ virtualScrolling: true, containerHeight: 0 }, undefined],
    [{ virtualScrolling: true, containerHeight: '300px' }, undefined],
    [{ virtualScrolling: true, containerHeight: 300, rowHeight: 0 }, undefined],
    [{ virtualScrolling: false, containerHeight: 300 }, undefined],
  ])('%o -> %s', (props, expected) => {
    expect(virtualHeight(props)).toBe(expected);
  });
});

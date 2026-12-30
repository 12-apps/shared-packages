/**
 * The native DataGrid's cells (FUT-8673), held to the native Table's guards
 * (FUT-8543, FUT-8553, FUT-8555): a cell clips what it holds, an amount
 * column is wide enough for its amount at the reader's font scale, a cell
 * says its column on a device, and a virtual row's text counts the font
 * scale and is capped so one line always fits the row. jsdom lays nothing
 * out, so the grid's width is handed to its `onLayout`.
 */
import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EN_US_DATA_GRID_COPY } from '../../../en-US.data-display';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import { InlineText } from '../../typography/InlineText/InlineText.native';
import { estimateText } from '../HeatMap/heat-map-measure.base';
import { TABLE_DENSITY_METRICS } from '../Table/Table.metrics';
import { cellTextStyle } from '../Table/TableParts.native';

import { GRID_CELL_PADDING } from './DataGrid.metrics';
import { DataGrid } from './DataGrid.native';
import { VIRTUALIZATION_THRESHOLD } from './DataGrid.state';
import type { DataGridProps, GridColumn } from './DataGrid.types.native';

type Layout = (event: { nativeEvent: { layout: { width: number; height: number } } }) => void;
const recorded = vi.hoisted(() => ({ onLayout: undefined as unknown }));
const texts = vi.hoisted(() => [] as Array<Record<string, unknown>>);
/** The platform the grid believes it runs on: the web by default, a phone for the device-only cell name. */
const platform = vi.hoisted(() => ({ os: 'web' }));
/** The reader's font scale, as the system's text size setting gives it. */
const reader = vi.hoisted(() => ({ fontScale: 1 }));

vi.mock('react-native', async importOriginal => {
  const actual = await importOriginal<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  return {
    ...actual,
    useWindowDimensions: () => ({ ...actual.useWindowDimensions(), fontScale: reader.fontScale }),
    Platform: new Proxy(actual.Platform, {
      get: (target, key) => (key === 'OS' ? platform.os : Reflect.get(target, key)),
    }),
    View: forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
      if (props.testID === 'datagrid') recorded.onLayout = props.onLayout;
      return createElement(actual.View as React.ElementType, { ...props, ref });
    }),
    Text: forwardRef<unknown, Record<string, unknown>>(function Recording(props, ref) {
      texts.push(props);
      return createElement(actual.Text as React.ElementType, { ...props, ref });
    }),
  };
});

afterEach(() => {
  recorded.onLayout = undefined;
  texts.length = 0;
  platform.os = 'web';
  reader.fontScale = 1;
});

/** Makes the reader's text `scale` times larger; `afterEach` puts it back to 1. */
function readAtFontScale(scale: number) {
  reader.fontScale = scale;
}

/** Makes the grid believe it runs on a phone; `afterEach` puts it back on the web. */
function runOnDevice() {
  platform.os = 'ios';
}

const theme = createUiTheme();
const factor = theme.density.factor;

type Row = { id: string; name: string; total: string };
const AMOUNT = 'R$ 1.234.567.890,12';
const LONG = 'Maria Aparecida dos Santos Oliveira de Albuquerque e Silva';
const nameColumn: GridColumn<Row> = { id: 'name', header: 'Name', accessor: 'name' };
const totalColumn = (sizing: Partial<GridColumn<Row>>): GridColumn<Row> => ({
  id: 'total',
  header: 'Total',
  accessor: 'total',
  type: 'currency',
  ...sizing,
});
const rows: Row[] = [{ id: 'a', name: 'Coxinha', total: AMOUNT }];

const draw = (props: Partial<DataGridProps<Row>> = {}) =>
  render(
    <UiProvider theme={theme}>
      <DataGrid<Row>
        rows={rows}
        columns={[nameColumn, totalColumn({ width: 96 })]}
        emptyText="Nothing here"
        copy={EN_US_DATA_GRID_COPY}
        {...props}
      />
    </UiProvider>,
  );

const measure = (width: number) =>
  act(() => (recorded.onLayout as Layout | undefined)?.({ nativeEvent: { layout: { width, height: 400 } } }));

const widthOf = (element: Element): number => Number.parseFloat((element as HTMLElement).style.width);

/** `overflow: 'hidden'` as react-native-web writes it on the element. */
const CLIPS = { overflowX: 'hidden', overflowY: 'hidden' };

/** The room the amount's text has inside its cell's padding, in dp. */
const textWidthOf = (testID: string) => widthOf(screen.getByTestId(testID)) - 2 * GRID_CELL_PADDING[1] * factor;

/** The amount's widest run with no space, at the cell's type size, in dp. */
const amountRun = () => estimateText('1.234.567.890,12', TABLE_DENSITY_METRICS.normal.fontSize * factor);

/** The props the last drawn Text holding `text` got. */
const drawnText = (text: string) => texts.filter(props => props.children === text).pop();

/** The props the last drawn text run (a Text holding a run of strings among a caller's elements) reading `text` got. */
const drawnRun = (text: string) =>
  texts.filter(props => Array.isArray(props.children) && props.children.join('') === text).pop();

describe('native DataGrid cells, clip (FUT-8673)', () => {
  it('clips a long text cell and its header inside the column, so nothing paints over the next one', () => {
    draw({ rows: [{ id: 'a', name: LONG, total: 'R$ 1,00' }], columns: [nameColumn, totalColumn({ width: 96 })] });
    measure(390);
    expect(screen.getByTestId('datagrid-cell-0-name')).toHaveStyle(CLIPS);
    expect(screen.getByTestId('datagrid-cell-0-total')).toHaveStyle(CLIPS);
    expect(screen.getByTestId('datagrid-header-name')).toHaveStyle(CLIPS);
  });

  it('clips a cell that opens its row on a press', () => {
    draw({ columns: [{ ...nameColumn, onCellClick: () => undefined }] });
    measure(390);
    expect(screen.getByTestId('datagrid-cell-0-name')).toHaveStyle(CLIPS);
  });
});

describe('native DataGrid cells, amount fit (FUT-8673)', () => {
  it('widens a px-wide amount column to its amount, so no digit is cut by the clip', () => {
    draw();
    measure(390);
    expect(textWidthOf('datagrid-cell-0-total')).toBeGreaterThanOrEqual(amountRun());
    expect(widthOf(screen.getByTestId('datagrid-header-total'))).toBe(widthOf(screen.getByTestId('datagrid-cell-0-total')));
  });

  it('widens an amount column at font scale 2', () => {
    readAtFontScale(2);
    draw();
    measure(390);
    expect(textWidthOf('datagrid-cell-0-total')).toBeGreaterThanOrEqual(2 * amountRun());
  });

  it('widens an amount column at font scale 3', () => {
    readAtFontScale(3);
    draw();
    measure(390);
    expect(textWidthOf('datagrid-cell-0-total')).toBeGreaterThanOrEqual(3 * amountRun());
  });

  it("widens a '20%' amount column to its amount", () => {
    draw({ columns: [nameColumn, totalColumn({ width: '20%' })] });
    measure(390);
    expect(textWidthOf('datagrid-cell-0-total')).toBeGreaterThanOrEqual(amountRun());
  });

  it("widens a '96px' or a fraction-wide amount column to its amount at font scale 2", () => {
    readAtFontScale(2);
    const { unmount } = draw({ columns: [nameColumn, totalColumn({ width: '96px' })] });
    measure(390);
    expect(textWidthOf('datagrid-cell-0-total')).toBeGreaterThanOrEqual(2 * amountRun());
    unmount();
    draw({ columns: [nameColumn, totalColumn({ width: 0.2 })] });
    measure(390);
    expect(textWidthOf('datagrid-cell-0-total')).toBeGreaterThanOrEqual(2 * amountRun());
  });

  it('lets the fit win over a px maxWidth for an amount column, while a text column keeps its maxWidth', () => {
    draw({
      rows: [{ id: 'a', name: LONG, total: AMOUNT }],
      columns: [{ ...nameColumn, maxWidth: 80 }, totalColumn({ maxWidth: '80px' })],
    });
    measure(390);
    expect(textWidthOf('datagrid-cell-0-total')).toBeGreaterThanOrEqual(amountRun());
    expect(widthOf(screen.getByTestId('datagrid-cell-0-name'))).toBe(80 * factor);
  });

  it('leaves a text column with a long value at its own width', () => {
    draw({ rows: [{ id: 'a', name: LONG, total: 'R$ 1,00' }], columns: [{ ...nameColumn, width: 120 }, totalColumn({ width: 96 })] });
    measure(390);
    expect(widthOf(screen.getByTestId('datagrid-cell-0-name'))).toBe(120 * factor);
  });
});

describe('native DataGrid cells, device name (FUT-8673)', () => {
  it('names each body cell "<column header>, <cell text>" on a device', () => {
    runOnDevice();
    draw();
    measure(390);
    expect(screen.getByLabelText('Name, Coxinha')).toBe(screen.getByTestId('datagrid-cell-0-name'));
    expect(screen.getByLabelText(`Total, ${AMOUNT}`)).toBe(screen.getByTestId('datagrid-cell-0-total'));
  });

  it('names a pressable cell the same way', () => {
    runOnDevice();
    draw({ columns: [{ ...nameColumn, onCellClick: () => undefined }] });
    measure(390);
    expect(screen.getByLabelText('Name, Coxinha')).toBe(screen.getByTestId('datagrid-cell-0-name'));
  });

  it("reads a pinned row's label before its first cell's name on a device, so the grouped cell never swallows it", () => {
    runOnDevice();
    draw({ pinnedRowId: 'a', pinnedRowLabel: 'Sua loja' });
    measure(390);
    expect(screen.getByLabelText('Sua loja, Name, Coxinha')).toBe(screen.getByTestId('datagrid-cell-0-name'));
    expect(screen.getByLabelText(`Total, ${AMOUNT}`)).toBe(screen.getByTestId('datagrid-cell-0-total'));
  });

  it("names a cell by its header's text before the column's ariaLabel", () => {
    runOnDevice();
    draw({ columns: [{ ...nameColumn, ariaLabel: 'Sort by product' }] });
    measure(390);
    expect(screen.getByLabelText('Name, Coxinha')).toBe(screen.getByTestId('datagrid-cell-0-name'));
  });

  it("names a cell by the column's ariaLabel when its header is an element or empty, never \", <text>\"", () => {
    runOnDevice();
    const { unmount } = draw({ columns: [{ ...nameColumn, header: <View />, ariaLabel: 'Produto' }] });
    measure(390);
    expect(screen.getByLabelText('Produto, Coxinha')).toBe(screen.getByTestId('datagrid-cell-0-name'));
    unmount();
    draw({ columns: [{ ...nameColumn, header: '', ariaLabel: 'Produto' }] });
    measure(390);
    expect(screen.getByLabelText('Produto, Coxinha')).toBe(screen.getByTestId('datagrid-cell-0-name'));
  });

  it('gives a cell no name when its header is an element and it has no ariaLabel, or its header is empty', () => {
    runOnDevice();
    const { unmount } = draw({ columns: [{ ...nameColumn, header: <View /> }] });
    measure(390);
    expect(screen.getByTestId('datagrid-cell-0-name').getAttribute('aria-label')).toBeNull();
    unmount();
    draw({ columns: [{ ...nameColumn, header: '' }] });
    measure(390);
    expect(screen.getByTestId('datagrid-cell-0-name').getAttribute('aria-label')).toBeNull();
  });

  it('gives a cell no name on the web, where the grid roles pair it with its header', () => {
    draw();
    measure(390);
    expect(screen.getByTestId('datagrid-cell-0-name').getAttribute('aria-label')).toBeNull();
  });
});

describe('native DataGrid cells, virtual row lines at the font scale (FUT-8673)', () => {
  const ROW_HEIGHT = 160;
  const many = (count: number): Row[] =>
    Array.from({ length: count }, (_, index) => ({ id: `r${index}`, name: LONG, total: AMOUNT }));
  /** The room for text in a virtual row, and one line's height at font scale 1, in dp. */
  const room = ROW_HEIGHT * factor - 2 * GRID_CELL_PADDING[0] * factor - 1;
  const lineHeight = () => {
    const style = cellTextStyle(theme, 'normal');
    return typeof style.lineHeight === 'number' ? style.lineHeight : 0;
  };

  it('counts the font scale in the lines a wrapped text cell shows, so every shown line fits the row', () => {
    readAtFontScale(3);
    draw({ rows: many(VIRTUALIZATION_THRESHOLD + 50), rowHeight: ROW_HEIGHT });
    measure(390);
    const lines = Number(drawnText(LONG)?.numberOfLines);
    expect(lines).toBeGreaterThanOrEqual(1);
    expect(lines * lineHeight() * 3).toBeLessThanOrEqual(room);
  });

  it('caps the font scale so one line of a text or an amount always fits the row', () => {
    readAtFontScale(3);
    draw({ rows: many(VIRTUALIZATION_THRESHOLD + 50) });
    measure(390);
    const cap = Number(drawnText(LONG)?.maxFontSizeMultiplier);
    expect(cap).toBeGreaterThanOrEqual(1);
    expect(cap).toBeLessThan(3);
    expect(Number(drawnText(AMOUNT)?.maxFontSizeMultiplier)).toBe(cap);
    // The amount stays whole: it wraps, never ends in an ellipsis.
    expect(drawnText(AMOUNT)?.numberOfLines).toBeUndefined();
  });

  /** Amounts with a space, which a fit to the widest run would let wrap to a second line the row has no room for. */
  const SPACED = ['R$ 0,50', 'US$ 12,00', '12 x R$ 9,90'];

  it.each([1.5, 2, 3])(
    'keeps a spaced amount on one line in a virtual row at font scale %s: its column fits the whole amount at the scale it is drawn at',
    scale => {
      readAtFontScale(scale);
      const spaced = Array.from({ length: VIRTUALIZATION_THRESHOLD + 50 }, (_, index) => ({
        id: `r${index}`,
        name: 'Coxinha',
        total: SPACED[index % SPACED.length] ?? '',
      }));
      draw({ rows: spaced });
      measure(390);
      const drawnScale = Math.min(scale, Number(drawnText(SPACED[0] ?? '')?.maxFontSizeMultiplier));
      const fontSize = TABLE_DENSITY_METRICS.normal.fontSize * factor;
      for (const amount of SPACED) {
        expect(textWidthOf('datagrid-cell-0-total')).toBeGreaterThanOrEqual(estimateText(amount, fontSize) * drawnScale);
      }
    },
  );

  it("caps the font scale of the text a column's cell element holds, as it caps a plain cell's", () => {
    readAtFontScale(3);
    const paid = (): React.ReactNode => (
      <>
        {'Pago '}
        <View testID="paid-dot" />
      </>
    );
    draw({ rows: many(VIRTUALIZATION_THRESHOLD + 50), columns: [nameColumn, { ...totalColumn({ width: 96 }), cell: paid }] });
    measure(390);
    const cap = Number(drawnText(LONG)?.maxFontSizeMultiplier);
    expect(cap).toBeLessThan(3);
    expect(drawnRun('Pago ')?.maxFontSizeMultiplier).toBe(cap);
  });

  it('caps the font scale of an InlineText a cell draws, as it is no text of the cell itself', () => {
    readAtFontScale(3);
    const paid = (): React.ReactNode => <InlineText>Pago</InlineText>;
    draw({ rows: many(VIRTUALIZATION_THRESHOLD + 50), columns: [nameColumn, { ...totalColumn({ width: 96 }), cell: paid }] });
    measure(390);
    const cap = Number(drawnText(LONG)?.maxFontSizeMultiplier);
    expect(cap).toBeLessThan(3);
    expect(drawnText('Pago')?.maxFontSizeMultiplier).toBe(cap);
  });

  it('leaves a plain body free to wrap at any font scale', () => {
    readAtFontScale(3);
    draw({ rows: many(3) });
    measure(390);
    expect(drawnText(LONG)?.numberOfLines).toBeUndefined();
    expect(drawnText(LONG)?.maxFontSizeMultiplier).toBeUndefined();
  });
});

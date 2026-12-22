import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { estimateText } from './heat-map-measure.base';
import { HeatMap } from './HeatMap.native';
import type { HeatMapProps } from './HeatMap.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { getContrastRatio } from '../../../tokens/color';

const layout: { notify?: ResizeObserverCallback } = {};

class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

/** Gives the grid a width, as a device's layout pass does: react-native-web reads the box a tick later. */
async function layOut(width: number): Promise<void> {
  const element = screen.getByTestId('hm');
  const readWidth = vi.fn(() => width);
  Object.defineProperty(element, 'offsetWidth', { configurable: true, get: readWidth });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 300 });
  act(() => layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver));
  await waitFor(() => expect(readWidth).toHaveBeenCalled());
}

/** The heat map's own blocks, top to bottom: what is drawn, and so what is not. */
const blocks = (): string[] =>
  Array.from(screen.getByTestId('hm').children, (block) => block.getAttribute('data-testid') ?? 'caption');

const windowOf = (width: number, fontScale = 1) =>
  vi.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width, height: 800, scale: 1, fontScale });

const LABELS = { above: 'acima da meta', below: 'abaixo da meta', empty: 'sem venda na hora' };

const WEEK = {
  rows: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((label, index) => ({ key: `${index}`, label })),
  columns: Array.from({ length: 14 }, (_, index) => ({ key: `${index + 10}`, label: `${index + 10}h` })),
  cells: [{ row: '0', column: '10', value: 1.23 }],
};

const DAY = {
  columns: Array.from({ length: 24 }, (_, hour) => ({ key: `${hour}`, label: `${hour}h` })),
  cells: Array.from({ length: 24 }, (_, hour) => ({ row: '1', column: `${hour}`, value: hour === 16 ? 9.02 : hour / 50 })),
};

const BASE: HeatMapProps = {
  rows: [
    { key: '1', label: 'Seg' },
    { key: '2', label: 'Ter' },
  ],
  columns: [
    { key: '10', label: '10h' },
    { key: '11', label: '11h' },
    { key: '12', label: '12h' },
  ],
  cells: [
    { row: '1', column: '10', value: 0.58 },
    { row: '1', column: '11', value: 0.2 },
    { row: '1', column: '12', value: null },
    { row: '2', column: '10', value: null, reason: 'unmeasured' },
    { row: '2', column: '11', value: 0.31 },
  ],
  scale: { target: 0.3, strongAbove: 0.45, strongBelow: 0.18 },
  formatValue: (value) => `${Math.round(value * 100)}%`,
  labels: LABELS,
  caption: 'Custo / vendas',
  transpose: false,
  dataTestId: 'hm',
};

const draw = (props: Partial<HeatMapProps> = {}, mode: 'light' | 'dark' = 'light') =>
  render(
    <UiProvider theme={{ mode }}>
      <HeatMap {...BASE} {...props} />
    </UiProvider>,
  );

const cell = (name: string): HTMLElement => screen.getByRole('cell', { name });

describe('HeatMap (native)', () => {
  beforeEach(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('is a table named by its caption, with a header for every row and column', () => {
    draw();
    expect(screen.getByRole('table', { name: 'Custo / vendas' })).toBe(screen.getByTestId('hm-table'));
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['10h', '11h', '12h']);
    expect(screen.getAllByRole('rowheader').map((header) => header.textContent)).toEqual(['Seg', 'Ter']);
  });

  it('names a cell by its row, its column, its figure and the words of the attention side', () => {
    draw();
    expect(cell('Seg, 10h, 58% acima da meta')).toHaveTextContent(/^58%$/);
    expect(cell('Seg, 11h, 20%')).toHaveAttribute('data-tone', 'below');
    expect(cell('Seg, 12h, — sem venda na hora')).toHaveAttribute('data-tone', 'empty');
  });

  it('draws the attention side bold and the other side not', () => {
    draw();
    const weight = (text: string) => screen.getByText(text).style.fontWeight;
    expect(weight('58%')).toBe('700');
    expect(weight('20%')).toBe('400');
  });

  it('leaves a cell nobody passed blank and unnamed', () => {
    draw();
    const blank = screen.getByTestId('hm-cell-2-12');
    expect(blank).toHaveAttribute('data-tone', 'blank');
    expect(blank).not.toHaveAttribute('aria-label');
    expect(blank).toBeEmptyDOMElement();
  });

  it('never says "no sale" of an unmeasured cell, and explains it in the legend once it has words', () => {
    draw();
    const unmeasured = screen.getByTestId('hm-cell-2-10');
    expect(unmeasured).toHaveAccessibleName('Ter, 10h, —');
    expect(unmeasured).toHaveAttribute('data-reason', 'unmeasured');
    expect(screen.getByTestId('hm-legend').textContent).toBe('abaixo da metaacima da meta— sem venda na hora');
    cleanup();
    draw({ labels: { ...LABELS, unmeasured: 'sem custo na hora' } });
    expect(cell('Ter, 10h, — sem custo na hora')).toBeInTheDocument();
    expect(screen.getByTestId('hm-legend-unmeasured')).toHaveTextContent('— sem custo na hora');
  });

  it('turned round, keeps each cell its value, its test id and its name', () => {
    draw({ transpose: true });
    expect(screen.getByTestId('hm')).toHaveAttribute('data-transposed', 'true');
    expect(screen.getAllByRole('rowheader').map((header) => header.textContent)).toEqual(['10h', '11h', '12h']);
    expect(screen.getByTestId('hm-cell-1-10')).toHaveAccessibleName('Seg, 10h, 58% acima da meta');
  });

  it("'auto' turns round below md and not from it up", () => {
    windowOf(390);
    draw({ transpose: 'auto' });
    expect(screen.getByTestId('hm')).toHaveAttribute('data-transposed', 'true');
    cleanup();
    windowOf(1280);
    draw({ transpose: 'auto' });
    expect(screen.getByTestId('hm')).toHaveAttribute('data-transposed', 'false');
  });

  it('takes the compact step for a week in a 280 card, by its own width and not the window', async () => {
    windowOf(1280);
    draw({ ...WEEK, transpose: true });
    expect(screen.getByTestId('hm')).toHaveAttribute('data-compact', 'false');
    await layOut(280);
    expect(screen.getByTestId('hm')).toHaveAttribute('data-compact', 'true');
    expect(cell('Seg, 10h, 123% acima da meta')).toBeInTheDocument();
  });

  it('at 575 keeps 24 hours as columns with the short figures, each cell still named whole', async () => {
    windowOf(1280);
    draw({ ...DAY, transpose: 'auto', formatValueDense: (value) => `${Math.round(value * 100)}` });
    await layOut(575);
    const root = screen.getByTestId('hm');
    expect(root).toHaveAttribute('data-dense', 'true');
    expect(root).toHaveAttribute('data-transposed', 'false');
    expect(cell('Seg, 16h, 902% acima da meta')).toHaveTextContent(/^902$/);
  });

  it.each([
    ['902%', 27.1],
    ['58%', 20.8],
    ['0h', 11.7],
    ['16:00', 24.9],
    ['—', 9],
  ])('estimates %s no narrower than a system font draws it at 9px bold (%d px)', (text, drawn) => {
    expect(estimateText(text, 9)).toBeGreaterThanOrEqual(drawn);
  });

  it('thins the dense labels it draws, never the ones it reads', async () => {
    windowOf(1280);
    const columns = DAY.columns.map(({ key }) => ({ key, label: `${key.padStart(2, '0')}:00` }));
    draw({ ...DAY, columns, transpose: 'auto', formatValueDense: (value) => `${Math.round(value * 100)}` });
    await layOut(530);
    const headers = screen.getAllByRole('columnheader');
    expect(headers.map((header) => header.getAttribute('aria-label'))).toEqual(columns.map(({ label }) => label));
    const drawn = headers.filter((header) => header.textContent !== '');
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn.length).toBeLessThan(headers.length);
  });

  it('without a shorter figure, 24 hours in 500 turn round rather than clip', async () => {
    windowOf(1280);
    draw({ ...DAY, transpose: 'auto' });
    await layOut(500);
    expect(screen.getByTestId('hm')).toHaveAttribute('data-transposed', 'true');
  });

  it("grows its boxes with the reader's font scale, and so tightens sooner", () => {
    windowOf(400, 1);
    draw({ ...WEEK, transpose: true });
    expect(screen.getByTestId('hm-cell-0-10')).toHaveStyle({ height: '28px' });
    expect(screen.getByTestId('hm')).toHaveAttribute('data-compact', 'false');
    cleanup();
    windowOf(400, 1.5);
    draw({ ...WEEK, transpose: true });
    expect(screen.getByTestId('hm-cell-0-10')).toHaveStyle({ height: '42px' });
    expect(screen.getByTestId('hm')).toHaveAttribute('data-compact', 'true');
  });

  it("gives the header the web's height: a 1.5 line, and a second gap before the first row", () => {
    draw();
    expect(screen.getByRole('columnheader', { name: '10h' }).style.lineHeight).toBe('16.5px');
    expect(screen.getByTestId('hm-header').style.marginBottom).toBe('3px');
  });

  it('draws the legend for the eye only, and not at all when told', () => {
    draw();
    expect(blocks()).toEqual(['caption', 'hm-table', 'hm-legend']);
    const legend = screen.getByTestId('hm-legend');
    expect(legend).toHaveAttribute('aria-hidden', 'true');
    for (const words of ['abaixo da meta', 'acima da meta', '— sem venda na hora']) {
      expect(within(legend).getByText(words)).toBeInTheDocument();
    }
    cleanup();
    draw({ legend: false });
    expect(blocks()).toEqual(['caption', 'hm-table']);
  });

  it.each(['light', 'dark'] as const)('reads every figure at 4.5:1 on its cell in %s', (mode) => {
    draw({}, mode);
    for (const text of ['58%', '31%', '20%']) {
      const figure = screen.getByText(text);
      const box = figure.closest('[role="cell"]') as HTMLElement;
      const ratio = getContrastRatio(getComputedStyle(figure).color, getComputedStyle(box).backgroundColor);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    }
  });
});

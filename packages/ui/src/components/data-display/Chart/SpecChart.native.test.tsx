import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SpecChartProps } from './SpecChart.native';
import {
  ChartSpecError,
  getChartSpecRenderer,
  getRegisteredChartSpecTypes,
  parseChartSpec,
  registerChartSpecRenderer,
  SpecChart,
} from '../../../charts/index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { tintOf } from '../../../tokens/declared-role';
import { createUiTheme } from '../../../tokens/theme';

const layout: { notify?: ResizeObserverCallback } = {};

class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

const spec = (extra: object = {}) =>
  parseChartSpec({ type: 'line', title: 'Vendas', xAxis: { key: 'mes' }, series: [{ key: 'total', label: 'Total' }, { key: 'meta', color: 'success' }], ...extra });

async function draw(props: Partial<SpecChartProps> = {}): Promise<void> {
  render(
    <UiProvider theme={{ mode: 'light' }}>
      <SpecChart spec={spec()} data={[{ mes: 'Jan', total: 10, meta: 20 }, { mes: 'Fev', total: 30, meta: 20 }]} testID="s" {...props} />
    </UiProvider>,
  );
  const box = screen.queryByTestId('s-container');
  if (!box) return;
  Object.defineProperty(box, 'offsetWidth', { configurable: true, value: 358 });
  Object.defineProperty(box, 'offsetHeight', { configurable: true, value: 400 });
  act(() => layout.notify?.([{ target: box } as unknown as ResizeObserverEntry], {} as ResizeObserver));
  await waitFor(() => expect(screen.queryByTestId('s-plot')).not.toBeNull());
}

const inks = (): Set<string | null> => new Set([...screen.getByTestId('s-plot').querySelectorAll('path')].map((mark) => mark.getAttribute('stroke')));

describe('SpecChart (native)', () => {
  beforeEach(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('draws the spec’s series in the theme’s own colours and reads their values', async () => {
    const { palette } = createUiTheme({ mode: 'light' });
    await draw();
    expect(inks()).toContain(tintOf(palette.primary));
    expect(inks()).toContain(tintOf(palette.success));
    expect(screen.getByRole('heading').textContent).toBe('Vendas');
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Jan: Total 10, meta 20; Fev: Total 30, meta 20');
  });

  it('hands the chart its size, its press and its style', async () => {
    const onClick = vi.fn();
    await draw({ size: 'xs', onClick, style: { marginTop: 7 } });
    expect(screen.getByTestId('s-container').style.height).toBe('200px');
    expect(screen.getByTestId('s-press')).toBeTruthy();
    expect(getComputedStyle(screen.getByTestId('s')).marginTop).toBe('7px');
  });

  it('fills its parent, or waits, when told to', async () => {
    await draw({ fillHeight: true });
    expect(getComputedStyle(screen.getByTestId('s')).height).toBe('100%');
    cleanup();
    await draw({ loading: true });
    expect(screen.getByTestId('s-loading-spinner')).toBeTruthy();
  });

  it('refuses an unknown type by name, never drawing it blank', () => {
    expect(() => spec({ type: 'funnel' })).toThrow(ChartSpecError);
    expect(() => spec({ type: 'funnel' })).toThrow('(line, bar, area, pie, donut');
    expect(getChartSpecRenderer('funnel')).toBeUndefined();
  });

  it('draws a donut spec as a ring with its words in the hole, and a pie spec with no hole', async () => {
    const round = { series: [{ key: 'total' }], centerLabel: { label: 'Total', value: '40' } };
    await draw({ spec: spec({ type: 'donut', ...round }) });
    expect(screen.getByTestId('s-centre').textContent).toBe('Total40');
    expect(screen.getByTestId('s-plot').querySelectorAll('path')).toHaveLength(2);
    cleanup();
    await draw({ spec: spec({ type: 'pie', ...round }) });
    expect(screen.queryAllByTestId('s-centre')).toHaveLength(0);
  });

  it.each([
    [{ label: 'Total' }, 'Total'],
    [{ value: 0 }, '0'],
    ['Hoje', 'Hoje'],
  ])('draws a donut spec with the centre it has: %j', async (centerLabel, words) => {
    await draw({ spec: spec({ type: 'donut', series: [{ key: 'total' }], centerLabel }) });
    expect(screen.getByTestId('s-centre').textContent).toBe(words);
  });

  it.each([
    [40, '"centerLabel" must be'],
    [{ label: 40 }, '"centerLabel.label" must be a string'],
    [{ label: 'Total', value: { amount: 40 } }, '"centerLabel.value" must be a string or a number'],
  ])('refuses a malformed centre by name, before anything is drawn: %j', (centerLabel, message) => {
    expect(() => spec({ type: 'donut', centerLabel })).toThrow(ChartSpecError);
    expect(() => spec({ type: 'donut', centerLabel })).toThrow(message);
  });

  it('takes a caller’s own type', async () => {
    registerChartSpecRenderer('steps', (own) => ({ type: 'bar', series: own.series.map(({ key }) => ({ dataKey: key, color: '#123456' })) }));
    expect(getRegisteredChartSpecTypes()).toEqual(['line', 'bar', 'area', 'pie', 'donut', 'steps']);
    await draw({ spec: spec({ type: 'steps' }) });
    expect(screen.getByTestId('s-plot').querySelectorAll('path[fill="#123456"]')).toHaveLength(2);
  });
});

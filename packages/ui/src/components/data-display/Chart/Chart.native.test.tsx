import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Chart } from './Chart.native';
import type { ChartProps } from './Chart.props.native';
import { nearestRow } from './chart-target.base';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

// A device's React Native (0.86) has no `absoluteFillObject`; react-native-web still does, and would hide its use.
vi.mock('react-native', async (importOriginal) => {
  const host = await importOriginal<typeof ReactNative>();
  Reflect.deleteProperty(host.StyleSheet, 'absoluteFillObject');
  return host;
});

const layout: { notify?: ResizeObserverCallback } = {};

class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

/**
 * Gives an element a size, as a device's layout pass does: react-native-web reads the box a tick later.
 * In one `act`, so what the size draws is there with its effects: react-native-web hears a press only from an effect on.
 */
async function layOut(element: Element, width: number, height: number): Promise<void> {
  await act(async () => {
    await new Promise<void>((read) => {
      const readWidth = (): number => {
        read();
        return width;
      };
      Object.defineProperty(element, 'offsetWidth', { configurable: true, get: readWidth });
      Object.defineProperty(element, 'offsetHeight', { configurable: true, value: height });
      layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
    });
  });
}

const rows = (): ChartProps['data'] => [
  { name: 'Jan', sales: 4000, cost: 2400 },
  { name: 'Fev', sales: 3000, cost: null },
  { name: 'Mar', sales: 2000, cost: 9800 },
];

const named = (): NonNullable<ChartProps['series']> => [
  { dataKey: 'sales', name: 'Vendas', color: '#111111' },
  { dataKey: 'cost', name: 'Custo', color: '#222222' },
];

const chartOf = (props: Partial<ChartProps>, mode: 'light' | 'dark' = 'light') => (
  <UiProvider theme={{ mode }}>
    <Chart data={rows()} series={named()} animate={false} testID="c" {...props} />
  </UiProvider>
);

/** Draws a chart and gives its box a size. */
async function draw(props: Partial<ChartProps> = {}, size: [number, number] = [358, 400]) {
  const view = render(chartOf(props));
  await layOut(screen.getByTestId('c-container'), ...size);
  return view;
}

/** The theme's quiet words, which the lines of a chart's axes are drawn in. */
const QUIET = createUiTheme().palette.text.secondary;
const plot = (): HTMLElement => screen.getByTestId('c-plot');
const paths = (match: string): Element[] => [...plot().querySelectorAll(`path${match}`)];
const attributes = (match: string, name: string): Array<string | null> => paths(match).map((mark) => mark.getAttribute(name));
/** The plot's bottom: where the category axis' line is. */
const floor = (): number => Number(/M[\d.]+,([\d.]+)H/.exec(attributes(`[stroke="${QUIET}"]`, 'd')[0] ?? '')?.[1]);
/** A label of the plot, by its text. */
const label = (text: string): CSSStyleDeclaration =>
  ([...plot().querySelectorAll('div')].find((node) => node.textContent === text) as HTMLElement).style;
/** The leftmost and rightmost x a grid's first line reaches: the plot's edges. */
const plotEdges = (): number[] => {
  const [, left, , right] = /M([\d.]+),([\d.]+)H([\d.]+)/.exec(paths('[stroke-opacity]')[0]?.getAttribute('d') ?? '') ?? [];
  return [Number(left), Number(right)];
};

describe('Chart (native)', () => {
  beforeEach(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('its box', () => {
    it('draws nothing until it has a width, then draws', async () => {
      render(chartOf({}));
      expect(screen.queryAllByTestId('c-plot')).toHaveLength(0);
      await layOut(screen.getByTestId('c-container'), 0, 400);
      expect(screen.queryAllByTestId('c-plot')).toHaveLength(0);
      await layOut(screen.getByTestId('c-container'), 358, 400);
      await waitFor(() => expect(paths('[stroke="#111111"]').length).toBeGreaterThan(0));
    });

    it('follows a new width', async () => {
      await draw();
      const [left, right] = plotEdges();
      await layOut(screen.getByTestId('c-container'), 658, 400);
      await waitFor(() => expect(plotEdges()).toEqual([left, (right ?? 0) + 300]));
    });

    it('takes its preset height at the reader’s font scale, and the box’s own height with fillHeight', async () => {
      vi.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width: 390, height: 800, scale: 1, fontScale: 2 });
      const { rerender } = render(chartOf({ height: 300 }));
      expect(screen.getByTestId('c-container').style.height).toBe('600px');
      rerender(chartOf({ height: 300, fillHeight: true }));
      expect(getComputedStyle(screen.getByTestId('c')).height).toBe('100%');
      await layOut(screen.getByTestId('c-container'), 358, 520);
      await waitFor(() => expect(plot().querySelector('svg')?.getAttribute('height')).toBe('520'));
    });

    it('takes a fixed width only when it is not responsive', () => {
      const { rerender } = render(chartOf({ width: 240 }));
      expect(screen.getByTestId('c-container').style.width).toBe('100%');
      rerender(chartOf({ width: 240, responsive: false }));
      expect(screen.getByTestId('c-container').style.width).toBe('240px');
    });

    it('leaves the plot out, not inside out, in a box too small for its axes', async () => {
      await draw({ onClick: vi.fn(), height: 60 }, [358, 60]);
      expect(paths('')).toHaveLength(0);
      expect(screen.queryAllByTestId('c-press')).toHaveLength(0);
      expect(screen.getByTestId('c-legend').textContent).toBe('CustoVendas');
    });

    it('makes room for its labels once their drawn width is known', async () => {
      await draw();
      expect(plotEdges()[0]).not.toBe(150);
      const drawn = screen.getAllByText('10000').find((text) => !plot().contains(text));
      expect(drawn?.closest('[aria-hidden="true"]')).not.toBeNull();
      await layOut(drawn as Element, 130, 24);
      // 130 px of text, the 6 px mark and the 14 px between them.
      await waitFor(() => expect(plotEdges()[0]).toBe(150));
    });
  });

  describe('its first frames', () => {
    const texts = (): Element[] => [...(plot().nextElementSibling?.children ?? [])];
    const shown = (): boolean => getComputedStyle(plot()).opacity !== '0';
    const measureTexts = async (width: number): Promise<void> => {
      for (const text of texts()) await layOut(text, width, 24);
    };
    const legendBox = (): Element => screen.getByTestId('c-legend').parentElement as Element;

    it('stay unseen until every label and the legend have been drawn once', async () => {
      await draw();
      expect(shown()).toBe(false);
      await measureTexts(40);
      expect(shown()).toBe(false);
      await layOut(legendBox(), 300, 30);
      await waitFor(() => expect(shown()).toBe(true));
    });

    it('do not wait for a label that is drawn with no width', async () => {
      await draw({ showLegend: false, axisValueFormatter: () => ' ' });
      await measureTexts(0);
      await waitFor(() => expect(shown()).toBe(true));
    });

    it('keep the last drawing while a new value’s label is measured, and read the new value at once', async () => {
      const { rerender } = await draw({ showLegend: false });
      await measureTexts(40);
      await waitFor(() => expect(shown()).toBe(true));
      const [before] = attributes('[stroke="#111111"]', 'd');
      rerender(chartOf({ showLegend: false, data: rows().map((row) => ({ ...row, sales: 40000 })) }));
      expect(attributes('[stroke="#111111"]', 'd')[0]).toBe(before);
      expect(plot().getAttribute('aria-label')).toContain('40000');
      await measureTexts(50);
      await waitFor(() => expect(attributes('[stroke="#111111"]', 'd')[0]).not.toBe(before));
      expect(shown()).toBe(true);
    });

    it('place a value’s label from the left, where a box still at its old width cannot move it', async () => {
      await draw();
      const { left, right, width } = label('10000');
      expect(right).toBe('');
      const drawn = screen.getAllByText('10000').find((text) => plot().contains(text)) as Element;
      expect(getComputedStyle(drawn).textAlign).toBe('right');
      // The label ends one tick mark (6 px) and its margin (14 px) before the axis.
      expect(parseFloat(left) + parseFloat(width)).toBeCloseTo((plotEdges()[0] ?? NaN) - 20, 1);
    });
  });

  describe('its marks', () => {
    it('draws a line with a dot at each value and a gap at an empty one', async () => {
      await draw({ type: 'line' });
      expect(attributes('[stroke="#111111"]', 'fill')).toEqual(['none', '#fff']);
      expect(attributes('[stroke="#111111"]', 'stroke-width')).toEqual(['2', '2']);
      expect(attributes('[stroke="#111111"]', 'd')[1]?.match(/M/g)).toHaveLength(3);
      expect(attributes('[stroke="#222222"]', 'd')[1]?.match(/M/g)).toHaveLength(2);
    });

    it('takes a series’ width, dash and no dots, and never dashes a dot', async () => {
      await draw({
        series: [
          { dataKey: 'sales', color: '#111111', strokeWidth: 3, dot: false },
          { dataKey: 'cost', color: '#222222', strokeDasharray: '4 4' },
        ],
      });
      expect(attributes('[stroke="#111111"]', 'stroke-width')).toEqual(['3']);
      expect(attributes('[stroke="#222222"]', 'stroke-dasharray')).toEqual(['4 4', null]);
    });

    it('fills an area under its line, at the web’s opacity or the series’ own', async () => {
      await draw({ type: 'area', series: [{ dataKey: 'sales', color: '#111111' }, { dataKey: 'cost', fill: '#333333', fillOpacity: 0.2 }] });
      expect(attributes('[fill="#111111"]', 'fill-opacity')).toEqual(['0.6']);
      expect(attributes('[fill="#333333"]', 'fill-opacity')).toEqual(['0.2']);
      expect(attributes('[stroke="#111111"]', 'stroke-width')).toEqual(['1']);
    });

    it('shows an area of one row as a dot', async () => {
      await draw({ type: 'area', data: [{ name: 'Jan', sales: 4000 }], series: [{ dataKey: 'sales', color: '#111111' }] });
      expect(attributes('[fill="#111111"][stroke="#111111"]', 'd')[0]).toContain('a3,3');
    });

    it('draws bars side by side, and on top of each other when stacked', async () => {
      const { rerender } = await draw({ type: 'bar', data: rows().slice(0, 1) });
      const starts = (): number[] => ['#111111', '#222222'].map((ink) => Number(/M([\d.]+)/.exec(attributes(`[fill="${ink}"]`, 'd')[0] ?? '')?.[1]));
      const [first, second] = starts();
      expect(second).toBeGreaterThan(first ?? Infinity);
      rerender(chartOf({ type: 'bar', data: rows().slice(0, 1), stacked: true }));
      const [below, above] = starts();
      expect(above).toBe(below);
    });

    it('puts a composed chart’s areas behind its bars and its bars behind its lines', async () => {
      await draw({
        type: 'composed',
        series: [
          { dataKey: 'sales', type: 'line', color: '#111111' },
          { dataKey: 'sales', type: 'bar', color: '#222222' },
          { dataKey: 'sales', type: 'area', color: '#333333' },
        ],
      });
      const inks = paths('').map((mark) => [mark.getAttribute('fill'), mark.getAttribute('stroke')].find((ink) => /^#(.)\1{5}$/.test(ink ?? '')));
      expect(inks.filter(Boolean)).toEqual(['#333333', '#333333', '#222222', '#111111', '#111111']);
    });

    it('keeps every dot and no dash of its bars in a composed chart, as the web does', async () => {
      await draw({
        type: 'composed',
        series: [
          { dataKey: 'sales', color: '#111111', dot: false },
          { dataKey: 'cost', type: 'bar', color: '#222222', strokeDasharray: '4 4' },
        ],
      });
      expect(paths('[stroke="#111111"][fill="#fff"]')).toHaveLength(1);
      expect(screen.getByTestId('c-legend').querySelectorAll('[data-legend-dashed]')).toHaveLength(0);
    });

    it('gives a composed chart only its series’ colour, and recharts’ thinner line', async () => {
      await draw({
        type: 'composed',
        series: [
          { dataKey: 'sales', color: '#111111' },
          { dataKey: 'cost', type: 'bar', color: '#222222', fill: '#333333', fillOpacity: 0.5 },
        ],
      });
      expect(attributes('[stroke="#111111"]', 'stroke-width')).toEqual(['1', '1']);
      expect(attributes('[fill="#222222"]', 'fill-opacity')).toEqual(['0.5']);
      expect(paths('[fill="#333333"]')).toHaveLength(0);
    });

    it('rounds and caps a bar by the caller’s numbers', async () => {
      await draw({ type: 'bar', barRadius: 5, maxBarWidth: 12 });
      const bar = attributes('[fill="#111111"]', 'd')[0] ?? '';
      expect(bar).toMatch(/A5,5/i);
      const across = [...bar.split('Z')[0]!.matchAll(/[ML]\s*([\d.]+),/g)].map(([, x]) => Number(x));
      expect(Math.max(...across) - Math.min(...across)).toBeCloseTo(12);
    });

    it('draws straight lines when it is not curved', async () => {
      await draw({ curved: false });
      expect(attributes('[stroke="#111111"]', 'd')[0]).not.toContain('C');
    });

    it('gives series with no colour the palette’s, or the caller’s', async () => {
      await draw({ series: [{ dataKey: 'sales' }], colors: ['#abcdef'] });
      expect(paths('[stroke="#abcdef"]')).toHaveLength(2);
    });
  });

  describe('its axes and grid', () => {
    it('writes the categories and the values through the caller’s format, the axis’ own first', async () => {
      const { rerender } = await draw({ valueFormatter: (value) => `R$ ${value}` });
      expect(plot().textContent).toContain('R$ 10000');
      expect(plot().textContent).toContain('JanFevMar');
      rerender(chartOf({ valueFormatter: (value) => `R$ ${value}`, axisValueFormatter: (value) => `${value / 1000} mil` }));
      expect(plot().textContent).toContain('10 mil');
      expect(plot().textContent).not.toContain('R$');
    });

    it('writes its labels at the size’s type, and makes room for them at the reader’s font scale', async () => {
      const reader = vi.spyOn(ReactNative, 'useWindowDimensions');
      reader.mockReturnValue({ width: 390, height: 800, scale: 1, fontScale: 1 });
      const { rerender } = await draw({ size: 'xs' });
      expect(label('Jan').fontSize).toBe('12px');
      rerender(chartOf({}));
      const strip = 400 - floor();
      reader.mockReturnValue({ width: 390, height: 800, scale: 1, fontScale: 2 });
      rerender(chartOf({ showLegend: false }));
      // The chart's height, the axis' strip and the bottom margin, all doubled.
      expect(floor()).toBeCloseTo(2 * (400 - 50));
      expect(strip).toBeCloseTo(50 + 27.92);
      expect(Number.parseFloat(label('10000').top)).toBeCloseTo(40 - 24);
    });

    it('reads its categories from the key it is given', async () => {
      await draw({ xAxisKey: 'mes', data: [{ mes: 'Abr', sales: 1 }, { mes: 'Mai', sales: 2 }] });
      expect(plot().textContent).toContain('AbrMai');
      expect(screen.getByRole('img').getAttribute('aria-label')).toContain('Mai: Vendas 2');
    });

    it('labels no more categories than it is told to', async () => {
      await draw({ maxCategoryTicks: 2 });
      expect(plot().textContent).toContain('JanMar');
    });

    it('shortens a long category, and keeps to whole numbers when told to', async () => {
      await draw({ data: [{ name: 'Cartão de crédito', sales: 1 }], tickLabelMaxChars: 6, allowDecimalTicks: false });
      expect(plot().textContent).toBe('01234Cartã…');
    });

    it('stands inside the caller’s margin, and so does the legend', async () => {
      const { rerender } = await draw();
      const [left = 0, right = 0] = plotEdges();
      const bottom = floor();
      rerender(chartOf({ margin: { top: 1, right: 60, bottom: 50, left: 40 } }));
      expect(plotEdges()).toEqual([left + 40, right - 30]);
      // The highest value's grid line.
      expect(attributes('[stroke-opacity]', 'd')[0]).toContain(',1H');
      expect(floor()).toBeLessThan(bottom);
      const { style } = screen.getByTestId('c-legend').parentElement as HTMLElement;
      expect([style.left, style.right, style.bottom]).toEqual(['40px', '60px', '50px']);
    });

    it('names its axes clear of their labels', async () => {
      const { rerender } = await draw({ margin: { left: 0 } });
      const [bare = 0] = plotEdges();
      const bottom = floor();
      rerender(chartOf({ margin: { left: 0 }, xAxisLabel: 'Mês', yAxisLabel: 'Reais' }));
      expect(plotEdges()[0]).toBeGreaterThan(bare + 5);
      expect(floor()).toBeCloseTo(bottom - 24);
      expect(Number.parseFloat(label('Mês').top)).toBeCloseTo(Number.parseFloat(label('Jan').top) + 24);
      // The labels' own colour: recharts' grey is 3.9:1 on white.
      expect([label('Mês').color, label('Reais').color]).toEqual([label('Jan').color, label('Jan').color]);
    });

    it('draws no grid when told not to', async () => {
      const { rerender } = await draw();
      expect(paths('[stroke-opacity="0.5"]')).toHaveLength(1);
      rerender(chartOf({ showCartesianGrid: false }));
      expect(paths('[stroke-opacity="0.5"]')).toHaveLength(0);
    });
  });

  describe('its legend', () => {
    it('names the series in order, with a dashed rule for a dashed one', async () => {
      await draw({ series: [{ dataKey: 'sales', name: 'Vendas', strokeDasharray: '4 4', color: '#111111' }, { dataKey: 'cost', color: '#222222' }] });
      const legend = screen.getByTestId('c-legend');
      expect([...legend.children].map((entry) => entry.textContent)).toEqual(['Vendas', 'cost']);
      expect(getComputedStyle(screen.getByText('cost')).color).toBe('rgba(0, 0, 0, 0.6)');
      expect(getComputedStyle(legend.lastElementChild?.firstElementChild as Element).backgroundColor).toBe('rgb(34, 34, 34)');
      expect(legend.querySelectorAll('[data-legend-dashed="true"] path[stroke="#111111"]')).toHaveLength(1);
    });

    it('takes the height it was laid out with from the plot, and none when it is hidden', async () => {
      const { rerender } = await draw();
      const one = floor();
      await layOut(screen.getByTestId('c-legend').parentElement as Element, 338, 0);
      expect(floor()).toBe(one);
      await layOut(screen.getByTestId('c-legend').parentElement as Element, 338, 64);
      await waitFor(() => expect(floor()).toBeLessThan(one - 30));
      rerender(chartOf({ showLegend: false }));
      expect(screen.queryAllByTestId('c-legend')).toHaveLength(0);
      expect(floor()).toBeGreaterThan(one);
    });
  });

  describe('what a screen reader gets', () => {
    it('reads every value in the caller’s words, and skips an empty one', async () => {
      await draw({ xAxisLabel: 'Mês', valueFormatter: (value) => `R$ ${value}` });
      expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Mês; Jan: Vendas R$ 4000, Custo R$ 2400; Fev: Vendas R$ 3000; Mar: Vendas R$ 2000, Custo R$ 9800');
    });

    it('says nothing of a chart with no value', async () => {
      await draw({ data: [] });
      expect(screen.queryAllByRole('img')).toHaveLength(0);
      expect(plot().getAttribute('aria-hidden')).toBe('true');
    });

    it('has its title as a heading', () => {
      render(chartOf({ title: 'Vendas', subtitle: 'Por mês' }));
      expect(screen.getByRole('heading', { level: 6 }).textContent).toBe('Vendas');
      expect(screen.getByTestId('c-subtitle').textContent).toBe('Por mês');
    });
  });

  describe('a press', () => {
    it.each([
      [0, 'Jan'],
      [100, 'Fev'],
      [280, 'Mar'],
    ])('%i px into the plot gives the row nearest to it', async (x, name) => {
      const onClick = vi.fn();
      await draw({ onClick });
      const target = screen.getByTestId('c-press');
      expect(target.outerHTML).toContain('tabindex="-1"');
      fireEvent.mouseDown(target, { clientX: x, clientY: 5, buttons: 1 });
      fireEvent.mouseUp(target, { clientX: x, clientY: 5 });
      fireEvent.click(target, { clientX: x, clientY: 5 });
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onClick).toHaveBeenCalledWith(expect.objectContaining({ name }));
    });

    it('has no target with no tooltip and no handler', async () => {
      await draw({ showTooltip: false });
      expect(screen.queryAllByTestId('c-press')).toHaveLength(0);
    });

    it('never picks a row with no category', () => {
      expect(nearestRow([10, null, 90], 48)).toBe(0);
      expect(nearestRow([10, null, 90], 52)).toBe(2);
      expect(nearestRow([null], 5)).toBeNull();
    });
  });

  describe('its card', () => {
    it('shows a spinner alone while loading', () => {
      render(chartOf({ loading: true, title: 'Vendas', height: 300, color: 'danger' }));
      expect(screen.getByTestId('c-loading').style.height).toBe('300px');
      expect(screen.getByTestId('c-loading-spinner').outerHTML).toMatch(/#d32f2f|211, ?47, ?47/i);
      const { alignItems, justifyContent } = getComputedStyle(screen.getByTestId('c-loading'));
      expect([alignItems, justifyContent]).toEqual(['center', 'center']);
      expect(screen.queryAllByText('Vendas')).toHaveLength(0);
    });

    it('wears neon on every part', async () => {
      await draw({ variant: 'neon', title: 'Vendas', subtitle: 'Por mês', series: [{ dataKey: 'sales' }] });
      const ink = (text: string): string => getComputedStyle(screen.getAllByText(text)[0] as Element).color;
      expect([ink('Vendas'), ink('Jan'), ink('Por mês')]).toEqual(['rgb(0, 255, 255)', 'rgb(0, 255, 255)', 'rgba(0, 255, 255, 0.7)']);
      expect(attributes('[stroke-opacity]', 'stroke')).toEqual(['rgba(0, 255, 255, 0.1)']);
      expect(paths('[stroke="#00ffff" i]')).toHaveLength(2);
    });

    it('has the look of its variant, colour and effects', () => {
      const { rerender } = render(chartOf({ variant: 'neon' }));
      const card = (): CSSStyleDeclaration => getComputedStyle(screen.getByTestId('c'));
      expect(card().backgroundColor).toBe('rgb(0, 0, 0)');
      const resting = card().boxShadow;
      rerender(chartOf({ variant: 'elevated' }));
      expect(card().boxShadow).not.toBe(resting);
      rerender(chartOf({ glow: true }));
      expect(card().boxShadow).toContain('30px');
      rerender(chartOf({ variant: 'gradient' }));
      const plain = card().backgroundColor;
      rerender(chartOf({ variant: 'gradient', gradient: true }));
      expect(card().backgroundColor).not.toBe(plain);
      rerender(chartOf({ variant: 'glass', glass: true }));
      expect(card().backgroundColor).toBe('rgba(255, 255, 255, 0.1)');
      rerender(chartOf({ glow: true, pulse: true, color: 'danger' }));
      expect(card().boxShadow).not.toContain('30px');
      expect(screen.getByTestId('c-pulse').outerHTML).toContain('211, 47, 47');
      rerender(chartOf({ disabled: true, style: { marginTop: 7 } }));
      expect([card().opacity, card().pointerEvents, card().marginTop]).toEqual(['0.5', 'none', '7px']);
    });

    it('lifts a dark card a step off the palette’s paper', () => {
      const { rerender } = render(chartOf({ variant: 'gradient' }, 'dark'));
      const flat = getComputedStyle(screen.getByTestId('c')).backgroundColor;
      rerender(chartOf({}, 'dark'));
      expect(getComputedStyle(screen.getByTestId('c')).backgroundColor).not.toBe(flat);
    });
  });

  describe('its first drawing', () => {
    const moving = (): string[] => [...plot().querySelectorAll<HTMLElement>('div')].map((layer) => layer.style.transform).filter(Boolean);
    const reduceMotion = (reduced: boolean) => vi.spyOn(ReactNative.AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduced);
    /** An animation that is started and never moves, so its first frame can be read. */
    const frozen = () => {
      const start = vi.fn();
      const animation = { start, stop: vi.fn(), reset: vi.fn() } as unknown as ReactNative.Animated.CompositeAnimation;
      return { start, timing: vi.spyOn(ReactNative.Animated, 'timing').mockReturnValue(animation) };
    };

    it('uncovers a line, which stands still under its cover, over the web’s duration or the caller’s', async () => {
      reduceMotion(false);
      const { start, timing } = frozen();
      const { rerender } = await draw({ animate: true, type: 'line' });
      expect(moving()).toEqual(['translateX(-358px)', 'translateX(358px)']);
      await waitFor(() => expect(start).toHaveBeenCalledTimes(1));
      expect(timing).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ toValue: 1, duration: 1500 }));
      rerender(chartOf({ animate: true, animationDuration: 300 }));
      await waitFor(() => expect(timing).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ duration: 300 })));
    });

    it('stacks its layers over the whole plot, on a host with no absoluteFillObject', async () => {
      reduceMotion(false);
      frozen();
      expect('absoluteFillObject' in ReactNative.StyleSheet).toBe(false);
      await draw({ animate: true, type: 'composed', series: [{ dataKey: 'sales', type: 'bar' }, { dataKey: 'cost', type: 'line' }] });
      const moved = [...plot().querySelectorAll<HTMLElement>('div')].filter((layer) => layer.style.transform);
      // The bars' layer, the line's cover and what stands still under it.
      expect(moved).toHaveLength(3);
      const layers = [plot(), ...plot().children, ...moved];
      expect(plot().children.length).toBeGreaterThanOrEqual(6);
      for (const layer of layers) {
        const { position, top, right, bottom, left } = getComputedStyle(layer);
        expect([position, top, right, bottom, left]).toEqual(['absolute', '0px', '0px', '0px', '0px']);
      }
    });

    it('grows a bar from its baseline', async () => {
      reduceMotion(false);
      frozen();
      await draw({ animate: true, type: 'bar' });
      const [, down = '', scale = ''] = /translateY\(([\d.]+)px\) scaleY\((\d)\)/.exec(moving()[0] ?? '') ?? [];
      // Scaled around the middle of a 400 px box, so it starts at the plot's floor.
      expect(Number(down) + 200).toBeCloseTo(322.08);
      expect(scale).toBe('0');
    });

    it('is whole at once under reduced motion', async () => {
      reduceMotion(true);
      frozen();
      await draw({ animate: true, type: 'bar' });
      await waitFor(() => expect(moving()).toEqual(['translateY(0px) scaleY(1)']));
    });

    it.each([
      ['asked for less motion', () => reduceMotion(true)],
      ['is on a device that cannot answer', () => vi.spyOn(ReactNative.AccessibilityInfo, 'isReduceMotionEnabled').mockRejectedValue(new Error('no answer'))],
    ])('starts no run for a person who %s', async (_who, answer) => {
      answer();
      const { start } = frozen();
      await draw({ animate: true, type: 'line' });
      await waitFor(() => expect(moving()).toEqual(['translateX(0px)', 'translateX(0px)']));
      expect(start).not.toHaveBeenCalled();
    });

    it('is not run again for new data', async () => {
      reduceMotion(false);
      const { start } = frozen();
      const { rerender } = await draw({ animate: true, type: 'bar' });
      await waitFor(() => expect(start).toHaveBeenCalledTimes(1));
      rerender(chartOf({ animate: true, type: 'bar', data: [{ name: 'Jan', sales: 1, cost: 2 }, { name: 'Fev', sales: 9, cost: 4 }] }));
      await act(async () => {});
      expect(start).toHaveBeenCalledTimes(1);
    });

    it('moves nothing with animate off', async () => {
      const { timing } = frozen();
      await draw({ animate: false, type: 'bar' });
      expect(moving()).toEqual([]);
      expect(timing).not.toHaveBeenCalled();
    });
  });
});

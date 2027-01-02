import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, type LayoutRectangle, type PressableProps, type View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TIMING_DIAGRAM_METRICS as M } from './TimingDiagram.metrics';
import { TimingDiagram } from './TimingDiagram.native';
import { phaseColor } from './TimingDiagram.styles.native';
import type { TimingData, TimingDiagramProps } from './TimingDiagram.types.native';
import { PT_BR_TIMING_DIAGRAM_COPY } from '../../../pt-BR.data-display';
import { UiProvider } from '../../../provider/UiProvider.native';
import { TIMING_PHASES } from '../../../tokens/ink.core';
import { createUiTheme } from '../../../tokens/theme';

/** What each bar's `Pressable` was last given: react-native-web drops the press area. */
const pressables = vi.hoisted(() => new Map<string, Record<string, unknown>>());
/** The reader's text size, which a browser does not have. */
const fontScaleOf = vi.hoisted(() => vi.fn(() => 1));

vi.mock('react-native', async (importOriginal) => {
  const native = await importOriginal<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const Pressable = forwardRef<View, PressableProps>(function Pressable(props, ref) {
    if (props.testID) pressables.set(props.testID, props as Record<string, unknown>);
    return createElement(native.Pressable, { ...props, ref });
  });
  return { ...native, Pressable, useWindowDimensions: () => ({ width: 390, height: 844, scale: 1, fontScale: fontScaleOf() }) };
});

const readAt = (fontScale: number): void => void fontScaleOf.mockReturnValue(fontScale);

const copy = PT_BR_TIMING_DIAGRAM_COPY;
const data: TimingData = { dns: 30, connect: 80, ssl: 120, request: 20, response: 250, total: 500 };

const diagram = (props: Partial<TimingDiagramProps> = {}): React.JSX.Element => (
  <UiProvider theme={{ mode: 'light' }}>
    <TimingDiagram copy={copy} data={data} animated={false} testID="diagram" {...props} />
  </UiProvider>
);
const draw = (props: Partial<TimingDiagramProps> = {}) => render(diagram(props));

const segments = (): Array<string | null> =>
  Array.from(screen.getByTestId('diagram').querySelectorAll('[data-testid^="timing-segment-"]'), (bar) => bar.getAttribute('data-testid'));
const segment = (key: string): HTMLElement => screen.getByTestId(`timing-segment-${key}`);
const percent = (value: string): number => {
  expect(value).toMatch(/%$/);
  return parseFloat(value);
};

/** Hands a node the layout a device would: jsdom measures nothing. */
type LaidOut = HTMLElement & { __reactLayoutHandler?: (event: { nativeEvent: { layout: LayoutRectangle } }) => void };
const layOut = (node: HTMLElement | null, width: number): void => {
  act(() => (node as LaidOut).__reactLayoutHandler?.({ nativeEvent: { layout: { x: 0, y: 0, width, height: 80 } } }));
};

beforeEach(() => {
  pressables.clear();
  fontScaleOf.mockReturnValue(1);
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('TimingDiagram (native)', () => {
  it('is a region a keyboard reaches, named and headed by the caller', () => {
    draw();
    const region = screen.getByRole('region', { name: copy.regionLabel });
    expect(region).toBe(screen.getByTestId('diagram'));
    expect(region).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('heading', { level: 6 })).toHaveTextContent(copy.heading);
  });

  it('answers to the web spelling of the test id too', () => {
    draw({ testID: undefined, 'data-testid': 'mine' });
    expect(screen.getByRole('region')).toBe(screen.getByTestId('mine'));
  });

  it('names each phase in the legend, in its colour, and drops the legend with the labels', () => {
    draw();
    const legend = within(screen.getByTestId('timing-legend'));
    [copy.dns, copy.connect, copy.ssl, copy.request, copy.response].forEach((label) => expect(legend.getByText(label)).toBeInTheDocument());
    expect(legend.getByTestId('timing-swatch-ssl')).toHaveStyle({ backgroundColor: phaseColor(createUiTheme(), 'ssl') });
    cleanup();
    draw({ showLabels: false });
    expect(screen.queryAllByTestId('timing-legend')).toHaveLength(0);
    expect(screen.queryAllByTestId('timing-label')).toHaveLength(0);
  });

  it('grows the bars with the reader text size, as rem does', () => {
    readAt(1.5);
    draw();
    expect(segment('connect')).toHaveStyle({ height: '48px', top: '12px' });
    expect(screen.getByTestId('timing-swatch-dns')).toHaveStyle({ width: '18px', height: '18px' });
  });

  it.each(['waterfall', 'stacked', 'horizontal'] as const)('tells a script the %s variant, and that it does not move', (variant) => {
    draw({ variant });
    const plot = screen.getByTestId('diagram').querySelector(`[data-variant="${variant}"]`) as HTMLElement;
    expect(plot).toContainElement(segment('dns'));
    expect(plot.querySelector('[data-animated="false"]')).not.toBeNull();
    expect(plot.querySelectorAll('[data-animated="true"]')).toHaveLength(0);
  });

  it('draws no plot for a variant it does not know', () => {
    draw({ variant: 'radial' as TimingDiagramProps['variant'] });
    expect(segments()).toEqual([]);
    expect(screen.getByTestId('timing-legend')).toBeInTheDocument();
  });
});

describe('which phases have a bar (native)', () => {
  it.each(['waterfall', 'stacked', 'horizontal'] as const)('%s drops a phase of 0 and an absent one, from the legend too', (variant) => {
    draw({ variant, data: { dns: 0, request: 50, response: 150, total: 200 } });
    expect(segments()).toEqual(['timing-segment-request', 'timing-segment-response']);
    const legend = within(screen.getByTestId('timing-legend'));
    expect(legend.queryAllByText(copy.dns)).toHaveLength(0);
    expect(legend.queryAllByText(copy.connect)).toHaveLength(0);
  });

  it('shares 200 ms between 50 and 150 when the rest is 0 or absent, over its own axis', () => {
    draw({ data: { dns: 0, request: 50, response: 150, total: 200 } });
    expect(['request', 'response'].map((key) => percent(segment(key).style.left))).toEqual([0, 25]);
    expect(['request', 'response'].map((key) => percent(segment(key).style.width))).toEqual([25, 75]);
    expect(Array.from(screen.getByTestId('timing-axis').children, (mark) => mark.textContent)).toEqual(['0ms', '100ms', '200ms']);
  });

  it('draws no bar at all when nothing took time', () => {
    draw({ data: { total: 0 } });
    expect(segments()).toEqual([]);
    expect(screen.getByTestId('timing-axis')).toHaveTextContent('0ms0ms0ms');
  });

  it('draws one phase over the whole plot', () => {
    draw({ data: { response: 90, total: 90 } });
    expect(segment('response').style.width).toBe('100%');
  });

  it.each(['waterfall', 'stacked'] as const)('%s keeps a tiny phase: seen, pressed and named by its own time', (variant) => {
    draw({ variant, data: { dns: 0.4, response: 9999.6, total: 10_000 } });
    const tiny = screen.getByRole('button', { name: `${copy.dns}: 0.4ms` });
    expect(percent(tiny.style.width)).toBeCloseTo(0.004, 6);
    const painted = variant === 'waterfall' ? screen.getByTestId('timing-mark-dns') : tiny;
    expect(painted).toHaveStyle({ minWidth: `${M.leastBarWidth}px`, backgroundColor: TIMING_PHASES.dns });
    // The figures and the other bar's place are the real ones.
    expect(screen.getByRole('button', { name: `${copy.response}: 10.00s` })).toBe(segment('response'));
    if (variant === 'waterfall') expect(percent(segment('response').style.left)).toBeCloseTo(0.004, 6);
    fireEvent.click(tiny);
    expect(screen.getByTestId('timing-tooltip')).toHaveTextContent(`${copy.dns}: 0.4ms`);
  });

  it('keeps a tiny phase in a horizontal row, with its label', () => {
    draw({ variant: 'horizontal', data: { dns: 0.4, response: 9999.6, total: 10_000 } });
    expect(screen.getByTestId('timing-bar-dns')).toHaveStyle({ minWidth: `${M.leastBarWidth}px` });
    expect(within(segment('dns')).getByTestId('timing-label')).toHaveTextContent('0.4ms');
  });

  it('paints a tiny last phase back into the plot, not out of it', () => {
    draw({ data: { dns: 9999.6, response: 0.4, total: 10_000 } });
    expect(screen.getByTestId('timing-mark-response')).toHaveStyle({ right: '0px' });
    expect(screen.getByTestId('timing-mark-dns')).toHaveStyle({ left: '0px' });
  });
});

describe('waterfall (native)', () => {
  it('starts each bar where the one before ended, a step lower', () => {
    draw();
    const bars = ['dns', 'connect', 'ssl', 'request', 'response'].map((key) => segment(key).style);
    expect(bars.map(({ left }) => percent(left))).toEqual([0, 6, 22, 46, 50]);
    expect(bars.map(({ width }) => percent(width))).toEqual([6, 16, 24, 4, 50]);
    expect(bars.map(({ top }) => top)).toEqual(['0px', '8px', '16px', '24px', '32px']);
    expect(bars.map(({ height }) => height)).toEqual(Array(5).fill('32px'));
  });

  it('fills each bar with its phase colour', () => {
    draw();
    expect(segment('ssl')).toHaveStyle({ backgroundColor: phaseColor(createUiTheme(), 'ssl') });
    expect(segment('response')).toHaveStyle({ backgroundColor: phaseColor(createUiTheme(), 'response') });
  });

  it('writes the time only in a bar past a tenth of the total', () => {
    draw();
    expect(screen.getAllByTestId('timing-label').map((label) => label.textContent)).toEqual(['80ms', '120ms', '250ms']);
  });

  it('keeps the axis under the last bar and at the caller height when that is lower', () => {
    draw();
    expect(screen.getByTestId('timing-axis')).toHaveStyle({ marginTop: '64px' });
    expect(screen.getByTestId('timing-axis')).toHaveTextContent('0ms250ms500ms');
    cleanup();
    draw({ height: 120 });
    expect(screen.getByTestId('timing-axis')).toHaveStyle({ marginTop: '120px' });
  });

  it('keeps every bar inside the plot when the phases add up to more than the total', () => {
    draw({ data: { dns: 100, response: 300, total: 200 } });
    expect(percent(segment('dns').style.width)).toBe(25);
    expect(percent(segment('response').style.left)).toBe(25);
    expect(percent(segment('response').style.width)).toBe(75);
  });

  it.each([
    { response: 1000, total: 8999, plot: 238, size: 12, why: 'at its own size where it fits' },
    { response: 12_345, total: 111_105, plot: 251, size: 10, why: 'smaller where it does not, down to 10 px' },
  ])('writes the time in a narrow bar $why', ({ response, total, plot, size }) => {
    draw({ data: { response, total } });
    expect(screen.getByTestId('timing-label')).toHaveStyle({ opacity: '0' });
    layOut(segment('response').parentElement, plot);
    const label = screen.getByTestId('timing-label');
    expect(label).toHaveStyle({ opacity: '1' });
    expect(parseFloat((label.firstElementChild as HTMLElement).style.fontSize)).toBeCloseTo(size, 1);
  });

  it.each([
    { fontScale: 1, plot: 249, why: 'just under 10 px' },
    { fontScale: 1.5, plot: 251, why: 'for a reader of larger text' },
  ])('leaves off a time that needs type too small to read, $why, and still gives it on a press', ({ fontScale, plot }) => {
    readAt(fontScale);
    draw({ data: { response: 12_345, total: 111_105 } });
    layOut(segment('response').parentElement, plot);
    expect(screen.queryAllByTestId('timing-label')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: `${copy.response}: 12.35s` }));
    expect(screen.getByTestId('timing-tooltip')).toHaveTextContent('12.35s');
  });

  it('prints a clock fraction without its noise', () => {
    draw({ data: { response: 45.30000001907, total: 45.30000001907 } });
    expect(screen.getByTestId('timing-label')).toHaveTextContent('45.3ms');
  });
});

describe('stacked (native)', () => {
  it('cuts one bar into the shares, under the total', () => {
    draw({ variant: 'stacked' });
    expect(['dns', 'connect', 'ssl', 'request', 'response'].map((key) => percent(segment(key).style.width))).toEqual([6, 16, 24, 4, 50]);
    expect(screen.getByText('Total: 500ms')).toBeInTheDocument();
  });

  it('reads times past a second in seconds, in the bars and in the total', () => {
    draw({ variant: 'stacked', data: { dns: 150, connect: 400, ssl: 600, request: 80, response: 1200, total: 2430 } });
    expect(screen.getAllByTestId('timing-label').map((label) => label.textContent)).toEqual(['400ms', '600ms', '1.20s']);
    expect(screen.getByText('Total: 2.43s')).toBeInTheDocument();
    expect(percent(segment('ssl').style.width)).toBeCloseTo((600 / 2430) * 100, 6);
    expect(percent(segment('response').style.width)).toBeCloseTo((1200 / 2430) * 100, 6);
  });

  it('rounds the two ends of the stack alone', () => {
    draw({ variant: 'stacked' });
    const corner = (key: string, side: 'Left' | 'Right'): number => parseFloat(segment(key).style[`borderTop${side}Radius`] || '0');
    expect([corner('dns', 'Left'), corner('response', 'Right')].every((radius) => radius > 0)).toBe(true);
    expect([corner('dns', 'Right'), corner('ssl', 'Left'), corner('ssl', 'Right'), corner('response', 'Left')]).toEqual([0, 0, 0, 0]);
  });

  it.each([
    { fontScale: 1, held: '44px', bar: '40px' },
    { fontScale: 1.5, held: '60px', bar: '60px' },
  ])('holds the bar its height with no phase to fill it, at a text size of $fontScale, so its axis stays under it', ({ fontScale, held, bar }) => {
    readAt(fontScale);
    [{ total: 0 }, { total: 500 }, { dns: 0, connect: 0, ssl: 0, request: 0, response: 0, total: 0 }, data].forEach((times) => {
      draw({ variant: 'stacked', data: times });
      const stack = screen.getByTestId('timing-stack');
      expect(stack).toHaveStyle({ height: held });
      expect(stack.firstElementChild).toHaveStyle({ position: 'absolute', height: bar });
      cleanup();
    });
  });

  it('gives the least width up from the wider bars, never past the end', () => {
    draw({ variant: 'stacked' });
    expect(segment('dns')).toHaveStyle({ flexShrink: '1' });
    expect(segment('response')).toHaveStyle({ flexShrink: '1' });
  });
});

describe('horizontal (native)', () => {
  it('draws 45 ms and 380 ms in their own ratio, on tracks of one width', () => {
    draw({ variant: 'horizontal', data: { dns: 45, response: 380, total: 425 } });
    const short = screen.getByTestId('timing-bar-dns');
    const long = screen.getByTestId('timing-bar-response');
    expect(percent(long.style.width) / percent(short.style.width)).toBeCloseTo(380 / 45, 6);
    expect(short).not.toHaveStyle({ flexGrow: '1' });
    const [first, second] = ['dns', 'response'].map((key) => Array.from(segment(key).children, (cell) => (cell as HTMLElement).style.flexBasis));
    expect(first).toEqual(second);
  });

  it('writes every row time whatever its share, and the total', () => {
    draw({ variant: 'horizontal' });
    (['dns', 'connect', 'ssl', 'request', 'response'] as const).forEach((key) => {
      expect(within(segment(key)).getByText(copy[key])).toBeInTheDocument();
      expect(segment(key)).toContainElement(screen.getByTestId(`timing-bar-${key}`));
    });
    expect(screen.getAllByTestId('timing-label').map((label) => label.textContent)).toEqual(['30ms', '80ms', '120ms', '20ms', '250ms']);
    expect(screen.getByText('Tempo total: 500ms')).toBeInTheDocument();
  });

  it('washes the bars only when animated, and never for a person who asked for less motion', async () => {
    draw({ variant: 'horizontal', animated: true });
    await act(async () => {});
    expect(screen.queryAllByTestId('timing-sheen')).toHaveLength(0);
    cleanup();
    vi.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(false);
    draw({ variant: 'horizontal', animated: true });
    await act(async () => {});
    expect(screen.getAllByTestId('timing-sheen')).toHaveLength(5);
  });
});

describe('the explanation of a bar (native)', () => {
  it.each(['waterfall', 'stacked'] as const)('%s shows it on a press, swaps it on another, and takes it away by itself', (variant) => {
    vi.useFakeTimers();
    draw({ variant });
    expect(screen.queryAllByTestId('timing-tooltip')).toHaveLength(0);
    fireEvent.click(segment('dns'));
    expect(screen.getByTestId('timing-tooltip')).toHaveTextContent(`${copy.dns}: 30ms`);
    act(() => void vi.advanceTimersByTime(M.tip.staysMs - 1));
    fireEvent.click(segment('ssl'));
    expect(screen.getByTestId('timing-tooltip')).toHaveTextContent(`${copy.ssl}: 120ms`);
    act(() => void vi.advanceTimersByTime(M.tip.staysMs - 1));
    expect(screen.getByTestId('timing-tooltip')).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(1));
    expect(screen.queryAllByTestId('timing-tooltip')).toHaveLength(0);
  });

  it('splits the free room round it by the middle of the bar', () => {
    draw();
    fireEvent.click(segment('response'));
    const bubble = screen.getByTestId('timing-tooltip');
    const grow = (node: Element | null): number => parseFloat((node as HTMLElement).style.flexGrow);
    expect([grow(bubble.previousElementSibling), grow(bubble.nextElementSibling)]).toEqual([0.75, 0.25]);
  });

  it.each(['waterfall', 'stacked'] as const)('%s lets a press through it, and does not read out twice what the bar says', (variant) => {
    draw({ variant });
    fireEvent.click(segment('ssl'));
    const layer = screen.getByTestId('timing-tooltip').parentElement?.parentElement;
    expect(layer).toHaveAttribute('aria-hidden', 'true');
    expect(layer).toHaveStyle({ pointerEvents: 'none' });
  });

  it('leaves the bars plain when the caller turns explanations off', () => {
    draw({ showTooltips: false });
    expect(segments()).toHaveLength(5);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  /** Where a press answers along the plot, from what the bar's `Pressable` was given. */
  const pressed = (key: string, start: number, size: number): [number, number] => {
    const slop = pressables.get(`timing-segment-${key}`)?.hitSlop as { left: number; right: number };
    return [start - slop.left, start + size + slop.right].map((edge) => Math.round(edge * 10) / 10) as [number, number];
  };

  it('takes a press 44 px wide and high round a thin bar, inside the plot', () => {
    draw({ data: { dns: 30, response: 470, total: 500 } });
    layOut(segment('dns').parentElement, 300);
    // 18 px long, with no room before it: all 26 that are missing come out of the wide bar.
    expect(pressables.get('timing-segment-dns')?.hitSlop).toEqual({ top: 0, bottom: 12, left: 0, right: 26 });
    expect(pressables.get('timing-segment-response')?.hitSlop).toEqual({ top: 6, bottom: 6, left: 0, right: 0 });
    expect(segment('dns')).toHaveStyle({ zIndex: '1' });
  });

  it('centres the press area on a thin bar between two wide ones, and leaves each of them 44 px', () => {
    draw({ data: { dns: 240, connect: 20, ssl: 240, total: 500 } });
    layOut(segment('dns').parentElement, 300);
    expect(pressed('connect', 144, 12)).toEqual([128, 172]);
    cleanup();
    draw({ data: { dns: 100, connect: 20, ssl: 380, total: 500 } });
    layOut(segment('dns').parentElement, 300);
    // The first bar is 60 long and may have a thin one on each side: it spares 8 to each.
    expect(pressed('connect', 60, 12)).toEqual([52, 96]);
  });

  it.each(['waterfall', 'stacked'] as const)('%s never takes a press from the next of four small phases at 320', (variant) => {
    draw({ variant, data: { dns: 10, connect: 10, ssl: 10, request: 10, response: 60, total: 100 } });
    layOut(segment('dns').parentElement, 238);
    expect(pressed('dns', 0, 23.8)).toEqual([0, 23.8]);
    expect(pressed('connect', 23.8, 23.8)).toEqual([23.8, 47.6]);
    expect(pressed('ssl', 47.6, 23.8)).toEqual([47.6, 71.4]);
    // The last of them has the wide bar beside it, which can spare the rest.
    expect(pressed('request', 71.4, 23.8)).toEqual([71.4, 115.4]);
    for (const key of ['dns', 'connect', 'ssl', 'request']) {
      fireEvent.click(segment(key));
      expect(screen.getByTestId('timing-tooltip')).toHaveTextContent('10ms');
      expect(screen.getByTestId('timing-tooltip')).toHaveTextContent(copy[key as 'dns']);
    }
  });

  it('takes the free plot after the last bar, when the phases stop short of the total', () => {
    draw({ data: { dns: 50, total: 500 } });
    layOut(segment('dns').parentElement, 300);
    expect(pressed('dns', 0, 30)).toEqual([0, 44]);
  });

  it('answers on the whole paint of a bar drawn wider than its place, on the side it is painted', () => {
    draw({ data: { dns: 0.1, connect: 0.1, ssl: 9999.6, request: 0.1, response: 0.1, total: 10_000 } });
    layOut(segment('dns').parentElement, 238);
    expect(pressed('dns', 0, 0)).toEqual([0, 4]);
    expect(pressed('response', 238, 0)).toEqual([234, 238]);
  });

  it('gives each 4 px bar of the stack its own press', () => {
    draw({ variant: 'stacked', data: { dns: 0.1, connect: 0.1, response: 9999.8, total: 10_000 } });
    layOut(segment('dns').parentElement, 238);
    expect(pressed('dns', 0, 4)).toEqual([0, 4]);
    expect(pressed('connect', 4, 4)).toEqual([4, 48]);
  });
});

describe('the entrance (native)', () => {
  it.each(['waterfall', 'stacked'] as const)('%s waits at its start for the device to answer about motion, and tells a script', async (variant) => {
    draw({ variant, animated: true });
    const start = (): string => (variant === 'waterfall' ? segment('response').style.opacity : segment('response').style.width);
    expect(parseFloat(start())).toBe(0);
    if (variant === 'waterfall') expect(segment('response').style.transform).toBe('translateX(-20px)');
    await act(async () => {});
    expect(parseFloat(start())).toBe(variant === 'waterfall' ? 1 : 50);
    expect(screen.getByTestId('diagram').querySelector('[data-animated="true"]')).not.toBeNull();
  });
});

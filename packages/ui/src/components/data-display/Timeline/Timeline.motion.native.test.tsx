import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Animated } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { TimelineItem } from './Timeline.base';
import { TIMELINE_METRICS as M } from './Timeline.metrics';
import { Timeline } from './Timeline.native';
import type { TimelineProps } from './Timeline.types.native';
import { PT_BR_UI_LABELS } from '../../../pt-BR.labels';
import { UiProvider } from '../../../provider/UiProvider.native';

const moveLess = (asked: boolean): void => void vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(asked);

const labels = PT_BR_UI_LABELS.timeline;
const entries: TimelineItem[] = [
  { id: '1', title: 'Pedido recebido', description: 'Recebemos o seu pedido', timestamp: '10:00' },
  { id: '2', title: 'Pedido separado', timestamp: '11:00' },
  { id: '3', title: 'Pedido enviado', timestamp: '14:00' },
];
const draw = (props: Partial<TimelineProps> = {}) =>
  render(
    <UiProvider theme={{ mode: 'light' }}>
      <Timeline items={entries} animated={false} labels={labels} {...props} />
    </UiProvider>,
  );

const dots = (): HTMLElement[] => screen.queryAllByTestId('timeline-dot');
const rows = (): HTMLElement[] => screen.queryAllByTestId('timeline-item-container');
const openers = (): HTMLElement[] => screen.queryAllByRole('button', { name: labels.expandDetails });

describe('the motion of a timeline (native)', () => {
  type Run = [value: Animated.Value, config: Animated.TimingAnimationConfig];
  /** The runs of one length that were asked for, each with the value it drives; the test build of `Animated` jumps to their end. */
  const runs = (durationMs: number): Run[] =>
    (vi.mocked(Animated.timing).mock.calls as unknown as Run[]).filter(([, config]) => config.duration === durationMs);
  const drive = (run: Run | undefined, value: number): void => act(() => run?.[0].setValue(value));

  beforeEach(() => {
    moveLess(true);
    vi.spyOn(Animated, 'timing');
    vi.spyOn(Animated, 'loop');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('brings the entries in one after the other, 100 ms apart, over half a second', async () => {
    moveLess(false);
    draw({ animated: true });
    expect(rows().map((row) => [row.style.opacity, row.style.transform])).toEqual(Array(3).fill(['0', 'translateX(-20px)']));
    await act(async () => {});
    expect(runs(M.slide.durationMs).map(([, { delay }]) => delay)).toEqual([0, 100, 200]);
    drive(runs(M.slide.durationMs)[1], 0.5);
    expect(rows().map((row) => row.style.opacity)).toEqual(['1', '0.5', '1']);
    expect(rows()[1]?.style.transform).toBe('translateX(-10px)');
  });

  const many = (count: number): TimelineItem[] =>
    Array.from({ length: count }, (_, index) => ({ id: `${index}`, title: `Etapa ${index + 1}`, timestamp: `${index}` }));
  const waits = (): number[] => runs(M.slide.durationMs).map(([, { delay }]) => delay ?? 0);

  it.each([1, 11, 12, 100])('brings the last of %i entries in within a second', async (count) => {
    moveLess(false);
    draw({ animated: true, items: many(count) });
    await act(async () => {});
    expect(waits()).toHaveLength(count);
    expect(waits().slice(0, 3)).toEqual([0, 100, 200].slice(0, count));
    expect(Math.max(...waits()) + M.slide.durationMs).toBeLessThanOrEqual(1000);
  });

  it('brings in within a second what a list gains after it is shown', async () => {
    moveLess(false);
    const { rerender } = draw({ animated: true, items: many(12) });
    await act(async () => {});
    vi.mocked(Animated.timing).mockClear();
    rerender(
      <UiProvider theme={{ mode: 'light' }}>
        <Timeline animated items={many(100)} labels={labels} />
      </UiProvider>,
    );
    await act(async () => {});
    expect(waits()).toHaveLength(88);
    expect(Math.max(...waits()) + M.slide.durationMs).toBeLessThanOrEqual(1000);
    expect(rows().every((row) => row.style.opacity === '1')).toBe(true);
  });

  it('breathes each dot out and back every 2 s, without an end', async () => {
    moveLess(false);
    draw({ animated: true });
    await act(async () => {});
    const laps = runs(M.pulse.durationMs);
    expect([laps.length, vi.mocked(Animated.loop).mock.calls.length]).toEqual([3, 3]);
    drive(laps[1], 0.5);
    expect(dots().map((dot) => [dot.style.opacity, dot.style.transform])).toEqual([['1', 'scale(1)'], ['0.8', 'scale(1.1)'], ['1', 'scale(1)']]);
    drive(laps[1], 1);
    expect(dots()[1]?.style.opacity).toBe('1');
    // CSS eases each half by itself, so a lap is slow at its middle too.
    expect([0, 0.5, 1].map((lap) => laps[0]?.[1].easing?.(lap))).toEqual([0, 0.5, 1]);
    expect(laps[0]?.[1].easing?.(0.45)).toBeGreaterThan(0.49);
  });

  it.each([
    ['asked for less motion', () => moveLess(true)],
    ['is on a device that has not answered', () => void vi.mocked(AccessibilityInfo.isReduceMotionEnabled).mockReturnValue(new Promise(() => {}))],
  ])('keeps the dots still for a person who %s', async (_who, answer) => {
    answer();
    draw({ animated: true });
    await act(async () => {});
    expect(Animated.loop).not.toHaveBeenCalled();
    expect(dots().map((dot) => dot.style.opacity)).toEqual(['', '', '']);
  });

  it('draws the entries in place at once for a person who asked for less motion, or a caller who did', async () => {
    draw({ animated: true });
    await act(async () => {});
    expect(rows().map((row) => row.style.opacity)).toEqual(['1', '1', '1']);
    cleanup();
    vi.mocked(Animated.timing).mockClear();
    moveLess(false);
    draw();
    await act(async () => {});
    expect([...rows(), ...dots()].map((node) => node.style.opacity)).toEqual(Array(6).fill(''));
    expect(Animated.loop).not.toHaveBeenCalled();
    expect(runs(M.slide.durationMs)).toHaveLength(0);
  });

  it('turns the toggle over 300 ms, and at once for a person who asked for less motion', async () => {
    moveLess(false);
    draw();
    await act(async () => {});
    const [toggle] = openers() as [HTMLElement];
    vi.mocked(Animated.timing).mockClear();
    fireEvent.click(toggle);
    expect(runs(M.turnMs).map(([, { toValue }]) => toValue)).toEqual([1]);
    expect(toggle.style.transform).toBe('rotate(180deg)');
    fireEvent.click(toggle);
    expect(toggle.style.transform).toBe('rotate(0deg)');
    cleanup();
    moveLess(true);
    draw();
    await act(async () => {});
    vi.mocked(Animated.timing).mockClear();
    fireEvent.click(openers()[0] as HTMLElement);
    expect([runs(M.turnMs).length, runs(0).length]).toEqual([0, 1]);
  });
});

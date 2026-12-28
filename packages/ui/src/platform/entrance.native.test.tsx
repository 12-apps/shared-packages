import { act, renderHook } from '@testing-library/react';
import { AccessibilityInfo, Animated } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useEntrance } from './entrance.native';

const now = (value: Animated.Value): number => (value as unknown as { __getValue: () => number }).__getValue();
const watchTiming = () => {
  const run = { start: vi.fn(), stop: vi.fn(), reset: vi.fn() };
  const timing = vi.spyOn(Animated, 'timing').mockReturnValue(run as unknown as Animated.CompositeAnimation);
  return { run, timing };
};

describe('useEntrance', () => {
  afterEach(() => vi.restoreAllMocks());

  it('runs once the device says motion is fine, with the caller timing, and stops on unmount', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const { run, timing } = watchTiming();
    const { result, unmount } = renderHook(() => useEntrance(true, { durationMs: 500, delayMs: 100 }));
    expect(run.start).not.toHaveBeenCalled();
    expect(now(result.current)).toBe(0);
    await act(async () => {});
    expect(run.start).toHaveBeenCalledTimes(1);
    expect(timing).toHaveBeenCalledWith(result.current, expect.objectContaining({ toValue: 1, duration: 500, delay: 100 }));
    unmount();
    expect(run.stop).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['asks for less motion', () => Promise.resolve(true)],
    ['cannot answer', () => Promise.reject(new Error('no service'))],
  ])('is at its end at once when the device %s', async (_case, answer) => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockImplementation(answer);
    const { run } = watchTiming();
    const { result } = renderHook(() => useEntrance(true, { durationMs: 500 }));
    await act(async () => {});
    expect(now(result.current)).toBe(1);
    expect(run.start).not.toHaveBeenCalled();
  });

  it('is at its end from the first frame when it is off', () => {
    const { result } = renderHook(() => useEntrance(false, { durationMs: 500 }));
    expect(now(result.current)).toBe(1);
  });

  it('starts nothing when the answer comes after the component is gone', async () => {
    const answers: Array<(reduced: boolean) => void> = [];
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise((resolve) => void answers.push(resolve)));
    const { run } = watchTiming();
    const { unmount } = renderHook(() => useEntrance(true, { durationMs: 500 }));
    unmount();
    await act(async () => answers.forEach((answer) => answer(false)));
    expect(run.start).not.toHaveBeenCalled();
  });
});

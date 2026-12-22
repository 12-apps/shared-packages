import { act, renderHook } from '@testing-library/react';
import { AccessibilityInfo, type EmitterSubscription } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useReducedMotion } from './reduced-motion.native';

let answer: (reduced: boolean) => void;
let refuse: (reason: Error) => void;
let change: (reduced: boolean) => void;
const remove = vi.fn();

beforeEach(() => {
  remove.mockClear();
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise((resolve, reject) => {
    answer = resolve;
    refuse = reject;
  }));
  vi.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_event, listener) => {
    change = listener as unknown as (reduced: boolean) => void;
    return { remove } as unknown as EmitterSubscription;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('useReducedMotion (native)', () => {
  it('is still until the setting is read, then follows it, and lets go on unmount', async () => {
    const { result, unmount } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(true);
    await act(async () => answer(false));
    expect(result.current).toBe(false);
    act(() => change(true));
    expect(result.current).toBe(true);
    unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('stays still when the first answer is less motion, then follows a change', async () => {
    const { result } = renderHook(() => useReducedMotion());
    await act(async () => answer(true));
    expect(result.current).toBe(true);
    act(() => change(false));
    expect(result.current).toBe(false);
  });

  it.each([true, false])('keeps a change to %s that came before a late first answer', async (changed) => {
    const { result } = renderHook(() => useReducedMotion());
    act(() => change(changed));
    await act(async () => answer(!changed));
    expect(result.current).toBe(changed);
  });

  it('stays still when the platform refuses to answer, and still follows a change', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      const { result } = renderHook(() => useReducedMotion());
      await act(async () => {
        refuse(new Error('no native module'));
        await new Promise((resolve) => { setImmediate(resolve); }); // Node reports a rejection after the microtasks
      });
      expect(unhandled).not.toHaveBeenCalled();
      expect(result.current).toBe(true);
      act(() => change(false));
      expect(result.current).toBe(false);
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });
});

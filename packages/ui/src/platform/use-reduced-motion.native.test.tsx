import { act, renderHook, waitFor } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useReducedMotion, useReducedMotionAnswer } from './use-reduced-motion.native';

afterEach(() => vi.restoreAllMocks());

describe('useReducedMotion', () => {
  it('asks the system, follows a change, and stops listening on unmount', async () => {
    const remove = vi.fn();
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const listen = vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove } as never);

    const { result, unmount } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(false);
    await waitFor(() => expect(result.current).toBe(true));
    const change = listen.mock.calls[0]?.[1] as unknown as (reduced: boolean) => void;
    act(() => change(false));
    expect(result.current).toBe(false);
    unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('keeps a change that came before the first answer', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const listen = vi.spyOn(AccessibilityInfo, 'addEventListener').mockReturnValue({ remove: vi.fn() } as never);

    const { result } = renderHook(() => useReducedMotion());
    const change = listen.mock.calls[0]?.[1] as unknown as (reduced: boolean) => void;
    act(() => change(true));
    // The first answer is a promise, so it lands here, after the change.
    await act(async () => {});
    expect(result.current).toBe(true);
  });

  it.each([true, false])('says it does not know until the system answers %s', async (answer) => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(answer);
    const { result } = renderHook(() => useReducedMotionAnswer());
    expect(result.current).toBeNull();
    await waitFor(() => expect(result.current).toBe(answer));
  });
});

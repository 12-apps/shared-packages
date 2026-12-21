import { act, renderHook, waitFor } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useReducedMotion } from './use-reduced-motion.native';

afterEach(() => vi.restoreAllMocks());

describe('useReducedMotion', () => {
  it('asks the system, follows a change, and stops listening on unmount', async () => {
    const remove = vi.fn();
    let change: (reduced: boolean) => void = () => {};
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    vi.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((_: string, listener: typeof change) => {
      change = listener;
      return { remove };
    }) as never);

    const { result, unmount } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(false);
    await waitFor(() => expect(result.current).toBe(true));
    act(() => change(false));
    expect(result.current).toBe(false);
    unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});

import { act, renderHook } from '@testing-library/react';
import { AccessibilityInfo, type EmitterSubscription } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useReducedMotion } from './reduced-motion.native';

describe('useReducedMotion', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is still until the setting is read, then follows it, and lets go on unmount', async () => {
    const remove = vi.fn();
    const heard: { change?: (enabled: boolean) => void } = {};
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    vi.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_name, listener) => {
      heard.change = listener as unknown as (enabled: boolean) => void;
      return { remove } as unknown as EmitterSubscription;
    });

    const { result, unmount } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(true);
    await act(async () => {});
    expect(result.current).toBe(false);

    act(() => heard.change?.(true));
    expect(result.current).toBe(true);

    unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});

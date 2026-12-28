import { act, renderHook } from '@testing-library/react';
import { AccessibilityInfo, type EmitterSubscription } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useReducedMotion } from './reduced-motion.native';

describe('useReducedMotion', () => {
  afterEach(() => vi.restoreAllMocks());

  it('keeps a change that came before the first answer', async () => {
    for (const changed of [true, false]) {
      const heard: { change?: (enabled: boolean) => void } = {};
      vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(!changed);
      vi.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation((_name, listener) => {
        heard.change = listener as unknown as (enabled: boolean) => void;
        return { remove: vi.fn() } as unknown as EmitterSubscription;
      });

      const { result, unmount } = renderHook(() => useReducedMotion());
      act(() => heard.change?.(changed));
      expect(result.current).toBe(changed);
      // The first answer is a promise, so it lands here, after the change.
      await act(async () => {});
      expect(result.current).toBe(changed);
      unmount();
    }
  });
});

import { renderHook } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { StorageProvider, useStorage, type UiStorage } from './index.native';

/**
 * `@12-apps/ui/utility/Storage` on React Native (FUT-6802): with no provider
 * the store lasts the process (React Native has no synchronous store of its
 * own, and the browser's `localStorage` is never touched); a host's binding
 * wins; and no call ever throws.
 */

const throwing = (): never => {
  throw new Error('the store is locked');
};

describe('useStorage (native)', () => {
  it('with no provider, keeps values for the process, never in localStorage', () => {
    window.localStorage.clear();
    const first = renderHook(() => useStorage()).result.current;
    first.setItem('kept', 'v1');
    const second = renderHook(() => useStorage()).result.current;
    expect(second.getItem('kept')).toBe('v1');
    expect(window.localStorage.getItem('kept')).toBeNull();
    second.removeItem('kept');
    expect(first.getItem('kept')).toBeNull();
  });

  it('a host binding wins, and a refusing one reads null and never throws', () => {
    const kept = new Map<string, string>([['kept', 'host']]);
    const bound: UiStorage = {
      getItem: (key) => kept.get(key) ?? null,
      setItem: (key, value) => void kept.set(key, value),
      removeItem: (key) => void kept.delete(key),
    };
    const { result } = renderHook(() => useStorage(), {
      wrapper: ({ children }: { children: React.ReactNode }) => <StorageProvider binding={bound}>{children}</StorageProvider>,
    });
    expect(result.current.getItem('kept')).toBe('host');
    result.current.setItem('next', 'v');
    expect(kept.get('next')).toBe('v');

    const refusing: UiStorage = { getItem: throwing, setItem: throwing, removeItem: throwing };
    const guarded = renderHook(() => useStorage(), {
      wrapper: ({ children }: { children: React.ReactNode }) => <StorageProvider binding={refusing}>{children}</StorageProvider>,
    });
    expect(guarded.result.current.getItem('kept')).toBeNull();
    expect(() => guarded.result.current.setItem('kept', 'x')).not.toThrow();
    expect(() => guarded.result.current.removeItem('kept')).not.toThrow();
  });
});

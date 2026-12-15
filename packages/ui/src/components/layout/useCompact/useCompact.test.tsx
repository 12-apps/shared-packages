import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useCompact } from './useCompact';
import { compactQuery } from './useCompact.base';

/** A `matchMedia` whose answer the test moves, as a window crossing the width would. */
function fakeMedia(initial: boolean) {
  const state = { matches: initial };
  const listeners = new Set<() => void>();
  const queries: string[] = [];
  const matchMedia = vi.fn((query: string) => {
    queries.push(query);
    return {
      get matches() {
        return state.matches;
      },
      media: query,
      addEventListener: (_: string, fn: () => void) => listeners.add(fn),
      removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
    };
  });
  vi.stubGlobal('matchMedia', matchMedia);
  return {
    queries,
    listeners,
    cross(next: boolean) {
      state.matches = next;
      listeners.forEach((fn) => fn());
    },
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('useCompact (web)', () => {
  it('asks matchMedia for the max-width 0.02px under the width, as MUI writes it', () => {
    expect(compactQuery(600)).toBe('(max-width: 599.98px)');
    const media = fakeMedia(true);
    const { result } = renderHook(() => useCompact(600));
    expect(result.current).toBe(true);
    expect(media.queries).toContain('(max-width: 599.98px)');
  });

  it('is false from the width up, and follows the window across it', () => {
    const media = fakeMedia(false);
    const { result, unmount } = renderHook(() => useCompact(600));
    expect(result.current).toBe(false);
    act(() => media.cross(true));
    expect(result.current).toBe(true);
    act(() => media.cross(false));
    expect(result.current).toBe(false);
    unmount();
    expect(media.listeners.size).toBe(0);
  });

  it('reads false where there is no matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined);
    const { result } = renderHook(() => useCompact(600));
    expect(result.current).toBe(false);
  });
});

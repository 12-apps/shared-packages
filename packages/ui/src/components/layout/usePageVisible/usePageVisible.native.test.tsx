import { act, renderHook } from '@testing-library/react';
import { AppState, type AppStateStatus } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { usePageVisible } from './usePageVisible.native';

interface App {
  go: (state: AppStateStatus) => void;
  listening: () => number;
}

/** An app of its own for each test, standing where `first` says. */
function openApp(first: AppStateStatus): App {
  const listeners = new Set<(state: AppStateStatus) => void>();
  const current = vi.spyOn(AppState, 'currentState', 'get').mockReturnValue(first);
  vi.spyOn(AppState, 'addEventListener').mockImplementation((_type, tell) => {
    listeners.add(tell);
    return { remove: () => listeners.delete(tell) } as unknown as ReturnType<typeof AppState.addEventListener>;
  });
  return {
    go: (state) => {
      current.mockReturnValue(state);
      act(() => listeners.forEach((tell) => tell(state)));
    },
    listening: () => listeners.size,
  };
}

afterEach(() => vi.restoreAllMocks());

describe('usePageVisible (native)', () => {
  it('follows the app to the background and back', () => {
    const { go } = openApp('active');
    const { result } = renderHook(() => usePageVisible());
    expect(result.current).toBe(true);
    go('background');
    expect(result.current).toBe(false);
    go('active');
    expect(result.current).toBe(true);
  });

  it('is false from the first render of an app started in the background', () => {
    openApp('background');
    const seen: boolean[] = [];
    renderHook(() => seen.push(usePageVisible()));
    expect(seen[0]).toBe(false);
  });

  it('stays true under a system question, where the app is still drawn', () => {
    const { go } = openApp('active');
    const { result } = renderHook(() => usePageVisible());
    go('inactive');
    expect(result.current).toBe(true);
  });

  it('stops listening once it is gone', () => {
    const { listening } = openApp('active');
    const { unmount } = renderHook(() => usePageVisible());
    expect(listening()).toBe(1);
    unmount();
    expect(listening()).toBe(0);
  });
});

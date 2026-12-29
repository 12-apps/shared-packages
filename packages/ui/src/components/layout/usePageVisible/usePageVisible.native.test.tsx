import { act, renderHook } from '@testing-library/react';
import { AppState, type AppStateStatus } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { usePageVisible } from './usePageVisible.native';

const app = { state: 'active' as AppStateStatus, listeners: new Set<(state: AppStateStatus) => void>() };

const go = (state: AppStateStatus): void => {
  app.state = state;
  act(() => app.listeners.forEach((tell) => tell(state)));
};

beforeEach(() => {
  app.state = 'active';
  app.listeners.clear();
  vi.spyOn(AppState, 'currentState', 'get').mockImplementation(() => app.state);
  vi.spyOn(AppState, 'addEventListener').mockImplementation((_type, tell) => {
    app.listeners.add(tell);
    return { remove: () => app.listeners.delete(tell) } as unknown as ReturnType<typeof AppState.addEventListener>;
  });
});

afterEach(() => vi.restoreAllMocks());

describe('usePageVisible (native)', () => {
  it('follows the app to the background and back', () => {
    const { result } = renderHook(() => usePageVisible());
    expect(result.current).toBe(true);
    go('background');
    expect(result.current).toBe(false);
    go('active');
    expect(result.current).toBe(true);
  });

  it('is false from the first render of an app started in the background', () => {
    app.state = 'background';
    const seen: boolean[] = [];
    renderHook(() => seen.push(usePageVisible()));
    expect(seen[0]).toBe(false);
  });

  it('stays true under a system question, where the app is still drawn', () => {
    const { result } = renderHook(() => usePageVisible());
    go('inactive');
    expect(result.current).toBe(true);
  });

  it('stops listening once it is gone', () => {
    renderHook(() => usePageVisible()).unmount();
    expect(app.listeners.size).toBe(0);
  });
});

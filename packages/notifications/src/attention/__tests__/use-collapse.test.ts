// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { focusAfterFold } from '../react/focus-after-fold';
import { EMPTY_NOTE_MS, useCollapse } from '../react/use-collapse';

vi.mock('../react/focus-after-fold', () => ({ focusAfterFold: vi.fn() }));

beforeEach(() => {
  vi.mocked(focusAfterFold).mockClear();
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** Opened by the reader with `count` things waiting. */
function opened(count: number) {
  const hook = renderHook((now: number) => useCollapse(now), { initialProps: count });
  act(() => hook.result.current.expand());
  expect(hook.result.current.open).toBe(true);
  return hook;
}

const pass = (ms: number): void => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

describe('the opened button, as what waits changes', () => {
  it('stays open when something arrives before "nothing to see" has folded it', () => {
    const { result, rerender } = opened(0);
    pass(EMPTY_NOTE_MS - 1);
    rerender(1);
    pass(EMPTY_NOTE_MS);
    expect(result.current.open).toBe(true);
  });

  it('folds at once when what arrived while it was open leaves again', () => {
    const { result, rerender } = opened(0);
    rerender(1);
    rerender(0);
    expect(result.current.open).toBe(false);
  });

  it('shows "nothing to see" for its whole time when opened again after the last one left', () => {
    const { result, rerender } = opened(1);
    rerender(0);
    act(() => result.current.expand());
    pass(EMPTY_NOTE_MS - 1);
    expect(result.current.open).toBe(true);
    pass(1);
    expect(result.current.open).toBe(false);
  });

  it('moves the focus for a tap once, and not again for a fold of its own', () => {
    const { rerender } = opened(1);
    rerender(0);
    expect(vi.mocked(focusAfterFold).mock.calls).toEqual([['open']]);
  });
});

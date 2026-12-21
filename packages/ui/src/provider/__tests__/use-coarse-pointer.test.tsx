import { act, renderHook } from '@testing-library/react';
import * as React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useCoarsePointer } from '../use-coarse-pointer';

/** A `matchMedia` for the one query the hook writes, over a pointer the test sets and can change. */
function mockPointer(initial: boolean) {
  const pointer = { coarse: initial };
  const listeners = new Set<() => void>();
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return query === '(pointer: coarse)' && pointer.coarse;
    },
    media: query,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  }));
  return {
    listeners,
    change(coarse: boolean) {
      pointer.coarse = coarse;
      for (const fn of listeners) fn();
    },
  };
}

const Readout = () => <span>{String(useCoarsePointer())}</span>;

describe('useCoarsePointer (web)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is true on a touch screen and false with a mouse', () => {
    mockPointer(true);
    expect(renderHook(useCoarsePointer).result.current).toBe(true);
    mockPointer(false);
    expect(renderHook(useCoarsePointer).result.current).toBe(false);
  });

  it('follows a change of pointer and drops its listener on unmount', () => {
    const pointer = mockPointer(false);
    const { result, unmount } = renderHook(useCoarsePointer);
    act(() => pointer.change(true));
    expect(result.current).toBe(true);
    unmount();
    expect(pointer.listeners.size).toBe(0);
  });

  it('answers false where the window has no matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(renderHook(useCoarsePointer).result.current).toBe(false);
  });

  it('answers false on a server render, even on a touch screen', () => {
    mockPointer(true);
    expect(renderToString(<Readout />)).toBe('<span>false</span>');
  });
});

import { ThemeProvider, createTheme } from '@mui/material/styles/index.js';
import { act, renderHook } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useBreakpointDown, useBreakpointUp } from '../use-breakpoint';

/**
 * A `matchMedia` that answers the two query shapes the hook writes, against a
 * window width the test sets and can change, the way a browser resize does.
 */
function mockWindow(initial: number) {
  const viewport = { width: initial };
  const listeners = new Set<() => void>();
  const matches = (query: string): boolean => {
    const max = /max-width:([\d.]+)px/.exec(query);
    if (max) return viewport.width <= Number(max[1]);
    const min = /min-width:([\d.]+)px/.exec(query);
    return min ? viewport.width >= Number(min[1]) : false;
  };
  vi.stubGlobal('matchMedia', (query: string) => ({
    get matches() {
      return matches(query);
    },
    media: query,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  }));
  return {
    resize(next: number) {
      viewport.width = next;
      for (const fn of listeners) fn();
    },
  };
}

const both = () => ({ downSm: useBreakpointDown('sm'), upMd: useBreakpointUp('md'), downLg: useBreakpointDown('lg') });

describe('useBreakpointDown / useBreakpointUp (web)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads a 390px phone as below sm and below md', () => {
    mockWindow(390);
    const { result } = renderHook(both);
    expect(result.current).toEqual({ downSm: true, upMd: false, downLg: true });
  });

  it('reads a 1280px computer as above sm and from md up', () => {
    mockWindow(1280);
    const { result } = renderHook(both);
    expect(result.current).toEqual({ downSm: false, upMd: true, downLg: false });
  });

  it('turns at the breakpoint itself as MUI does: 600px is not down(sm), 900px is up(md)', () => {
    const window = mockWindow(599);
    const { result } = renderHook(() => ({ downSm: useBreakpointDown('sm'), upMd: useBreakpointUp('md') }));
    expect(result.current.downSm).toBe(true);
    act(() => window.resize(600));
    expect(result.current.downSm).toBe(false);
    act(() => window.resize(899));
    expect(result.current.upMd).toBe(false);
    act(() => window.resize(900));
    expect(result.current.upMd).toBe(true);
  });

  it("follows the host theme's own breakpoints", () => {
    mockWindow(700);
    const theme = createTheme({ breakpoints: { values: { xs: 0, sm: 768, md: 1024, lg: 1280, xl: 1600 } } });
    const wrapper = ({ children }: { children: React.ReactNode }) => <ThemeProvider theme={theme}>{children}</ThemeProvider>;
    const { result } = renderHook(() => useBreakpointDown('sm'), { wrapper });
    expect(result.current).toBe(true);
  });

  it('answers false where the window has no matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined);
    const { result } = renderHook(() => useBreakpointDown('sm'));
    expect(result.current).toBe(false);
  });
});

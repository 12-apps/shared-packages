import { ThemeProvider, createTheme } from '@mui/material/styles/index.js';
import { act, render, renderHook, screen } from '@testing-library/react';
import * as React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BREAKPOINT_KEYS } from '../../tokens/breakpoints';
import { ThemeScope } from '../ThemeScope';
import { UiProvider } from '../UiProvider';
import { useBreakpointDown, useBreakpointUp } from '../use-breakpoint';
import { useUiTheme } from '../use-ui-theme';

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

  it('answers false on a server render, whatever the window', () => {
    mockWindow(1280);
    const Readout = () => <span>{`${useBreakpointUp('md')} ${useBreakpointDown('xl')}`}</span>;
    expect(renderToString(<Readout />)).toBe('<span>false false</span>');
  });

  it.each([
    { width: 599.94, down: true, up: false },
    { width: 599.97, down: false, up: false },
    { width: 600, down: false, up: true },
    { width: 600.5, down: false, up: true },
  ])('at $width px, a fraction around sm: down $down, up $up', ({ width, down, up }) => {
    mockWindow(width);
    const { result } = renderHook(() => ({ down: useBreakpointDown('sm'), up: useBreakpointUp('sm') }));
    expect(result.current).toEqual({ down, up });
  });

  it("follows a UiProvider's breakpoints, and a change of them while mounted", () => {
    mockWindow(700);
    const page = { sm: 768 };
    const Readout = () => <span data-testid="sm">{String(useBreakpointDown('sm'))}</span>;
    const drawn = (breakpoints: { sm: number }) => (
      <UiProvider theme={{ breakpoints }}>
        <Readout />
      </UiProvider>
    );
    const { rerender } = render(drawn(page));
    expect(screen.getByTestId('sm')).toHaveTextContent('true');
    rerender(drawn({ sm: 640 }));
    expect(screen.getByTestId('sm')).toHaveTextContent('false');
  });

  it("inside a ThemeScope reads the scope's breakpoints, not the page's", () => {
    mockWindow(700);
    const page = createTheme({ breakpoints: { values: { xs: 0, sm: 768, md: 1024, lg: 1280, xl: 1600 } } });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ThemeProvider theme={page}>
        <ThemeScope theme={createTheme()}>{children}</ThemeScope>
      </ThemeProvider>
    );
    const { result } = renderHook(() => useBreakpointDown('sm'), { wrapper });
    expect(result.current).toBe(false);
  });

  // `xs` starts at 0: no window is narrower.
  it.each(BREAKPOINT_KEYS.filter((key) => key !== 'xs'))('asks for %s at the pixel useUiTheme names', (key) => {
    const values = { xs: 0, sm: 610, md: 910, lg: 1210, xl: 1610 };
    const theme = createTheme({ breakpoints: { values } });
    const wrapper = ({ children }: { children: React.ReactNode }) => <ThemeProvider theme={theme}>{children}</ThemeProvider>;
    const window = mockWindow(values[key]);
    const { result } = renderHook(
      () => ({ named: useUiTheme().breakpoints[key], up: useBreakpointUp(key), down: useBreakpointDown(key) }),
      { wrapper },
    );
    expect(result.current).toEqual({ named: values[key], up: true, down: false });
    act(() => window.resize(values[key] - 1));
    expect(result.current).toMatchObject({ up: false, down: true });
  });
});

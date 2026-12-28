import { act, render, renderHook, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { ThemeScope } from './ThemeScope.native';
import { useBreakpointDown, useBreakpointUp } from './use-breakpoint.native';
import { UiProvider } from './UiProvider.native';
import { BREAKPOINTS } from '../tokens/breakpoints';

/**
 * Rendered through react-native-web, which takes the window from
 * `documentElement.clientWidth` (jsdom leaves it at 0) and re-reads it on
 * `resize`: the same stand-in for a device turning the Dialog side-panel
 * test uses.
 */
function setWindow(width: number): void {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

const both = () => ({ downSm: useBreakpointDown('sm'), upMd: useBreakpointUp('md'), downLg: useBreakpointDown('lg') });

describe('useBreakpointDown / useBreakpointUp (native)', () => {
  afterEach(() => setWindow(0));

  it('reads a 390dp phone as below sm and below md', () => {
    setWindow(390);
    const { result } = renderHook(both);
    expect(result.current).toEqual({ downSm: true, upMd: false, downLg: true });
  });

  it('reads a 1280dp tablet or desktop window as above sm and from md up', () => {
    setWindow(1280);
    const { result } = renderHook(both);
    expect(result.current).toEqual({ downSm: false, upMd: true, downLg: false });
  });

  it('re-renders when the window changes, turning at the breakpoint as the web does', () => {
    setWindow(599);
    const { result } = renderHook(() => useBreakpointDown('sm'));
    expect(result.current).toBe(true);
    setWindow(BREAKPOINTS.sm);
    expect(result.current).toBe(false);
  });

  it("reads the provider theme's breakpoints", () => {
    setWindow(390);
    const theme = { breakpoints: { sm: 360 } };
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <UiProvider theme={theme}>{children}</UiProvider>
    );
    const { result } = renderHook(() => useBreakpointDown('sm'), { wrapper });
    expect(result.current).toBe(false);
  });

  it("follows a change of the provider's breakpoints, and the innermost scope's", () => {
    setWindow(700);
    const Readout = () => <span data-testid="sm">{String(useBreakpointDown('sm'))}</span>;
    const drawn = (page: number, scope?: number) => (
      <UiProvider theme={{ breakpoints: { sm: page } }}>
        {scope === undefined ? <Readout /> : <ThemeScope theme={{ breakpoints: { sm: scope } }}><Readout /></ThemeScope>}
      </UiProvider>
    );
    const { rerender } = render(drawn(768));
    expect(screen.getByTestId('sm')).toHaveTextContent('true');
    rerender(drawn(640));
    expect(screen.getByTestId('sm')).toHaveTextContent('false');
    rerender(drawn(640, 800));
    expect(screen.getByTestId('sm')).toHaveTextContent('true');
  });
});

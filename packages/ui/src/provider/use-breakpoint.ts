import { useTheme } from '@mui/material/styles/index.js';
import * as React from 'react';

import type { UiBreakpoint } from '../tokens/breakpoints';

/**
 * The web reading of a width: a `matchMedia` query, as MUI's `useMediaQuery`
 * writes it, so a screen that moves off `mui/useMediaQuery` turns at the same
 * pixel. `down` is `max-width: <value - 0.05>px` (a 600px window is not
 * `down('sm')`), `up` is `min-width: <value>px`.
 *
 * Without `matchMedia` (a server render, a test DOM that lacks it) the answer
 * is `false`, MUI's own `noSsr: false` default.
 */
export function useMediaMatch(query: string): boolean {
  const subscribe = React.useCallback(
    (onChange: () => void) => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    [query],
  );
  const read = React.useCallback(
    () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches,
    [query],
  );
  return React.useSyncExternalStore(subscribe, read, () => false);
}

/**
 * The theme's breakpoint in px, read off MUI's theme and not through
 * `useUiTheme`: that view derives the whole theme, and a first load that asks
 * for one width would download it (FUT-8337). The number is the same one.
 */
function useBreakpointValue(key: UiBreakpoint): number {
  return useTheme().breakpoints.values[key];
}

/** `true` while the window is narrower than the theme's `key` breakpoint (MUI's `down`). */
export function useBreakpointDown(key: UiBreakpoint): boolean {
  const value = useBreakpointValue(key);
  return useMediaMatch(`(max-width:${value - 0.05}px)`);
}

/** `true` while the window is at least the theme's `key` breakpoint wide (MUI's `up`). */
export function useBreakpointUp(key: UiBreakpoint): boolean {
  const value = useBreakpointValue(key);
  return useMediaMatch(`(min-width:${value}px)`);
}

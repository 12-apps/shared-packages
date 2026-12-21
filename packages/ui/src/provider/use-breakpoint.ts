import * as React from 'react';

import { useUiTheme } from './use-ui-theme';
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

/** `true` while the window is narrower than the theme's `key` breakpoint (MUI's `down`). */
export function useBreakpointDown(key: UiBreakpoint): boolean {
  const { breakpoints } = useUiTheme();
  return useMediaMatch(`(max-width:${breakpoints[key] - 0.05}px)`);
}

/** `true` while the window is at least the theme's `key` breakpoint wide (MUI's `up`). */
export function useBreakpointUp(key: UiBreakpoint): boolean {
  const { breakpoints } = useUiTheme();
  return useMediaMatch(`(min-width:${breakpoints[key]}px)`);
}

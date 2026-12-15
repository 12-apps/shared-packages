import * as React from 'react';

import { compactQuery } from './useCompact.base';

/** No window (server render, a test without one): not compact, the wide layout. */
const NO_MEDIA = (): boolean => false;

/**
 * `true` while the window is narrower than `px` (`matchMedia`), re-rendering when
 * it crosses that width. Without `matchMedia` it reads `false`.
 */
export function useCompact(px: number): boolean {
  const query = compactQuery(px);
  const subscribe = React.useCallback(
    (onChange: () => void) => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => undefined;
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
  return React.useSyncExternalStore(subscribe, read, NO_MEDIA);
}

import { useCallback } from 'react';

import type { OpenLinkOptions } from './Link.base';
import { useLinkPort } from './Link.port';
import { isOpenable } from './Link.safe';

/** The browser's own ways to leave the page, with no host router: one object, so a test can watch them. */
export const browserOpen = {
  load: (to: string, replace: boolean): void => (replace ? window.location.replace(to) : window.location.assign(to)),
  tab: (to: string): void => {
    window.open(to, '_blank', 'noopener,noreferrer');
  },
};

/**
 * Opens a destination the way a `Link` would, for a control that is not a
 * link (a `Button` that leads somewhere): in-app paths through the host's
 * router, outside addresses in a new tab or through the host's own opener.
 * Without a host router an in-app path is a full page load. A destination
 * `isOpenable` refuses does nothing.
 */
export function useOpenLink(): (to: string, options?: OpenLinkOptions) => void {
  const port = useLinkPort();
  return useCallback(
    (to: string, { external = false, replace = false }: OpenLinkOptions = {}) => {
      if (!isOpenable(to, { external })) return;
      if (external) {
        if (port?.openExternal) port.openExternal(to);
        else browserOpen.tab(to);
        return;
      }
      if (port) port.navigate(to, { replace });
      else browserOpen.load(to, replace);
    },
    [port],
  );
}

import { useCallback } from 'react';

import type { OpenLinkOptions } from './Link.base';
import { useLinkPort } from './Link.port';

/**
 * Opens a destination the way a `Link` would, for a control that is not a
 * link (a `Button` that leads somewhere): in-app paths through the host's
 * router, outside addresses in a new tab or through the host's own opener.
 * Without a host router an in-app path is a full page load.
 */
export function useOpenLink(): (to: string, options?: OpenLinkOptions) => void {
  const port = useLinkPort();
  return useCallback(
    (to: string, { external = false, replace = false }: OpenLinkOptions = {}) => {
      if (external) {
        if (port?.openExternal) port.openExternal(to);
        else window.open(to, '_blank', 'noopener,noreferrer');
        return;
      }
      if (port) port.navigate(to, { replace });
      else if (replace) window.location.replace(to);
      else window.location.assign(to);
    },
    [port],
  );
}

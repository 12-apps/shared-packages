import { useCallback } from 'react';
import { Linking } from 'react-native';

import type { OpenLinkOptions } from './Link.base';
import { useLinkPort } from './Link.port';

/**
 * The native `useOpenLink`: in-app paths through the host's navigator,
 * outside addresses through the host's opener or the OS. With no host
 * navigator an in-app path goes to the OS too, as a deep link.
 */
export function useOpenLink(): (to: string, options?: OpenLinkOptions) => void {
  const port = useLinkPort();
  return useCallback(
    (to: string, { external = false, replace = false }: OpenLinkOptions = {}) => {
      if (external) {
        if (port?.openExternal) port.openExternal(to);
        else void Linking.openURL(to);
        return;
      }
      if (port) port.navigate(to, { replace });
      else void Linking.openURL(to);
    },
    [port],
  );
}

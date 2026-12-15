import { useCallback } from 'react';
import { Linking } from 'react-native';

import type { OpenLinkOptions } from './Link.base';
import { useLinkPort } from './Link.port';
import { isOpenable } from './Link.safe';

/**
 * The native `useOpenLink`: in-app paths through the host's navigator,
 * outside addresses through the host's opener or the OS. With no host
 * navigator an in-app path does nothing (the OS has no route for it), and a
 * destination `isOpenable` refuses never opens.
 */
export function useOpenLink(): (to: string, options?: OpenLinkOptions) => void {
  const port = useLinkPort();
  return useCallback(
    (to: string, { external = false, replace = false }: OpenLinkOptions = {}) => {
      if (!isOpenable(to, { external })) return;
      if (external) {
        // The OS refuses an address no app handles: that is not this screen's failure.
        if (port?.openExternal) port.openExternal(to);
        else Linking.openURL(to).catch(() => undefined);
        return;
      }
      // An in-app path is the host navigator's: with none, there is nowhere to go.
      if (port) port.navigate(to, { replace });
    },
    [port],
  );
}

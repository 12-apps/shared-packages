import * as React from 'react';

import { PortalContext } from './portal-store.native';
import type { PortalProps } from './Portal.types.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { byWhatItHolds, type InlineLevel } from '../../../platform/inline-level';
import { ownWords } from '../../../platform/words-around';

const NO_HOST =
  '@12-apps/ui Portal: no PortalHost is mounted above, so the children render in place. Mount <PortalHost> at the app root.';

/**
 * The native `Portal`: React Native has no `createPortal` into another view, so
 * the children are handed to the nearest `PortalHost`, which draws them. With no
 * host they render in place, never nothing, and development is told.
 */
export function Portal({ children, disablePortal = false }: PortalProps): React.JSX.Element | null {
  const host = React.useContext(PortalContext);
  const theme = useUiTheme();
  const key = React.useId();
  const hosted = host !== null && !disablePortal;
  // Where the web draws it at the body, whatever is around it says nothing about these words.
  const words = disablePortal ? children : ownWords(children);
  const orphaned = host === null && !disablePortal;

  React.useLayoutEffect(() => {
    if (hosted) host.set(key, { node: words, theme });
    else host?.remove(key);
  });
  React.useLayoutEffect(() => () => host?.remove(key), [host, key]);

  React.useEffect(() => {
    // eslint-disable-next-line no-console -- a missing host has no other channel.
    if (orphaned && __DEV__) console.warn(NO_HOST);
  }, [orphaned]);

  return hosted ? null : <>{words}</>;
}

(Portal as InlineLevel).inlineLevel = ({ disablePortal, children }) => !disablePortal || byWhatItHolds({ children });

import * as React from 'react';

import { PortalContext } from './portal-store.native';
import type { PortalProps } from './Portal.types.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { pageAround } from '../../../tokens/page-around';
import { byWhatItHolds, type InlineLevel } from '../../../platform/inline-level';

const NO_HOST =
  '@12-apps/ui Portal: no PortalHost is mounted above, so the children render in place. Mount <PortalHost> at the app root.';

/**
 * The native `Portal`: React Native has no `createPortal` into another view, so
 * the children are handed to the nearest `PortalHost`, which draws them. With no
 * host they render in place, never nothing, and development is told.
 */
export function Portal({ children, disablePortal = false }: PortalProps): React.JSX.Element | null {
  const host = React.useContext(PortalContext);
  const around = useUiTheme();
  // What leaves a gradient Card is drawn on the page again.
  const theme = pageAround(around) ?? around;
  const key = React.useId();
  const hosted = host !== null && !disablePortal;
  const orphaned = host === null && !disablePortal;

  React.useLayoutEffect(() => {
    if (hosted) host.set(key, { node: children, theme });
    else host?.remove(key);
  });
  React.useLayoutEffect(() => () => host?.remove(key), [host, key]);

  React.useEffect(() => {
    // eslint-disable-next-line no-console -- a missing host has no other channel.
    if (orphaned && __DEV__) console.warn(NO_HOST);
  }, [orphaned]);

  return hosted ? null : <>{children}</>;
}

(Portal as InlineLevel).inlineLevel = ({ disablePortal, children }) => !disablePortal || byWhatItHolds({ children });

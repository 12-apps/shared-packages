import Box from '@mui/material/Box/index.js';
import * as React from 'react';

import type { PullRefreshBaseProps } from './PullRefresh.base';

/** The web `PullRefresh`: the shared contract, nothing more. */
export type PullRefreshProps = PullRefreshBaseProps;

type Live = typeof import('./PullRefresh.live').PullRefreshLive;

/** The gesture once its chunk has arrived, kept so that a later mount has it at once. */
let arrived: Live | null = null;
const waitingMounts = new Set<() => void>();

const onArrival = (listener: () => void): (() => void) => {
  waitingMounts.add(listener);
  return () => waitingMounts.delete(listener);
};

function arrive(gesture: Live): void {
  arrived = gesture;
  waitingMounts.forEach((listener) => listener());
}

/** The server never draws the gesture, so hydration may not either, even when the chunk is already here. */
const nothingYet = (): null => null;

/** The gesture, loaded the first time a mount is `live`: most pages never are. */
function useLiveGesture(live: boolean, onLoadError: PullRefreshProps['onLoadError']): Live | null {
  const gesture = React.useSyncExternalStore(onArrival, () => arrived, nothingYet);
  const failed = React.useRef(onLoadError);
  React.useEffect(() => {
    failed.current = onLoadError;
  });
  React.useEffect(() => {
    if (!live) return undefined;
    let waiting = true;
    import('./PullRefresh.live').then(
      ({ PullRefreshLive }) => arrive(PullRefreshLive),
      (error: unknown) => {
        if (waiting) failed.current?.(error);
      },
    );
    return () => {
      waiting = false;
    };
  }, [live]);
  return live ? gesture : null;
}

/**
 * Pull the page down to refresh it. The host is `display: contents`, so the
 * children stay their parent's own flex or grid items, and the gesture arrives
 * beside them: they never mount again for it.
 */
export function PullRefresh({ children, enabled = true, onRefresh, dataTestId, onLoadError, ...rest }: PullRefreshProps): React.JSX.Element {
  const Gesture = useLiveGesture(enabled && onRefresh !== undefined, onLoadError);
  return (
    <Box data-testid={dataTestId} sx={{ display: 'contents' }}>
      {children}
      {Gesture ? <Gesture {...rest} onRefresh={onRefresh} /> : null}
    </Box>
  );
}

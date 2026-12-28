import Box from '@mui/material/Box/index.js';
import * as React from 'react';

import { acquireOverscrollLock } from './overscroll-lock';
import { PULL_REFRESH_Z_INDEX, pullRefreshStatus, type PullRefreshBaseProps, type PullRefreshUpdate } from './PullRefresh.base';
import { listenForPull, paintPull, type PullGestureProps } from './PullRefresh.gesture';
import { PullRefreshIndicator } from './PullRefreshIndicator';

/** The web `PullRefresh`: the shared contract, nothing more. */
export type PullRefreshProps = PullRefreshBaseProps;

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect;

/** Follows the finger while `live`, and answers the phase of the pull. */
function usePull(live: boolean, props: PullGestureProps) {
  const host = React.useRef<HTMLDivElement>(null);
  const chip = React.useRef<HTMLDivElement>(null);
  const latest = React.useRef(props);
  const [phase, setPhase] = React.useState<PullRefreshUpdate['phase']>('idle');
  const { refreshing } = props;

  useIsomorphicLayoutEffect(() => {
    latest.current = props;
  });
  useIsomorphicLayoutEffect(() => {
    if (!live || host.current === null) return undefined;
    const stop = listenForPull({ host: host.current, chip: () => chip.current, latest, setPhase });
    const unlock = acquireOverscrollLock();
    return () => {
      stop();
      unlock();
    };
  }, [live]);
  // Out while a refresh runs, away once it ends.
  useIsomorphicLayoutEffect(() => {
    const { thresholdPx } = latest.current;
    paintPull(chip.current, refreshing ? thresholdPx : 0, thresholdPx, false);
  }, [live, refreshing]);

  return { host, chip, phase: refreshing ? ('refreshing' as const) : phase };
}

/**
 * Pull the page down to refresh it. The host is `display: contents`, so the
 * children stay their parent's own flex or grid items.
 */
export function PullRefresh({
  children,
  enabled = true,
  refreshing,
  onRefresh,
  labels,
  tracker,
  thresholdPx,
  canStart,
  offsetTop = 0,
  zIndex = PULL_REFRESH_Z_INDEX,
  dataTestId,
  indicatorTestId,
}: PullRefreshProps): React.JSX.Element {
  const live = enabled && onRefresh !== undefined;
  const { host, chip, phase } = usePull(live, { refreshing, onRefresh, tracker, thresholdPx, canStart });
  return (
    <Box ref={host} data-testid={dataTestId} sx={{ display: 'contents' }}>
      {children}
      {live ? (
        <PullRefreshIndicator
          ref={chip}
          phase={phase}
          status={pullRefreshStatus(phase, labels)}
          offsetTop={offsetTop}
          zIndex={zIndex}
          dataTestId={indicatorTestId}
        />
      ) : null}
    </Box>
  );
}

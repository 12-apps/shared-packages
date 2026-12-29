import * as React from 'react';

import { acquireOverscrollLock } from './overscroll-lock';
import { pullRefreshStatus, type PullRefreshBaseProps, type PullRefreshUpdate } from './PullRefresh.base';
import { listenForPull, paintPull, type PullGestureProps } from './PullRefresh.gesture';
import { PullRefreshIndicator } from './PullRefreshIndicator';

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect;

/** Follows the finger on the chip's parent, and answers the phase of the pull. */
function usePull(props: PullGestureProps) {
  const chip = React.useRef<HTMLDivElement>(null);
  const latest = React.useRef(props);
  const [phase, setPhase] = React.useState<PullRefreshUpdate['phase']>('idle');
  const { refreshing } = props;

  useIsomorphicLayoutEffect(() => {
    latest.current = props;
  });
  useIsomorphicLayoutEffect(() => {
    // Not a ref of the host's own: in a first commit React sets it after this runs.
    const host = chip.current?.parentElement;
    if (!host) return undefined;
    const stop = listenForPull({ host, chip: () => chip.current, latest, setPhase });
    const unlock = acquireOverscrollLock();
    return () => {
      stop();
      unlock();
    };
  }, []);
  // Out while a refresh runs, away once it ends.
  useIsomorphicLayoutEffect(() => {
    const { thresholdPx } = latest.current;
    paintPull(chip.current, refreshing ? thresholdPx : 0, thresholdPx, false);
  }, [refreshing]);

  return { chip, phase: refreshing ? ('refreshing' as const) : phase };
}

export interface PullRefreshLiveProps
  extends PullGestureProps,
    Pick<PullRefreshBaseProps, 'labels' | 'offsetTop' | 'zIndex' | 'indicatorTestId'> {}

/** The gesture itself: the listeners, the overscroll lock and the chip. A direct child of the host it listens on. */
export function PullRefreshLive({ labels, offsetTop, zIndex, indicatorTestId, ...gesture }: PullRefreshLiveProps): React.JSX.Element {
  const { chip, phase } = usePull(gesture);
  return (
    <PullRefreshIndicator
      ref={chip}
      phase={phase}
      status={pullRefreshStatus(phase, labels)}
      offsetTop={offsetTop}
      zIndex={zIndex}
      dataTestId={indicatorTestId}
    />
  );
}

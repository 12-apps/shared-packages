import type { PullRefreshLabels, PullRefreshTracker } from './PullRefresh.base';

export const THRESHOLD = 60;

export const LABELS: PullRefreshLabels = {
  pulling: 'Pull to refresh',
  armed: 'Release to refresh',
  refreshing: 'Refreshing',
};

/** The simplest pull there is: a downward drag, with no resistance. */
export function pullTracker(): PullRefreshTracker {
  let from: number | null = null;
  let distance = 0;
  const reset = (): void => {
    from = null;
    distance = 0;
  };
  return {
    begin: ({ y }) => {
      from = y;
      distance = 0;
    },
    move: ({ y }) => {
      distance = from === null ? 0 : Math.max(0, y - from);
      if (distance === 0) return { phase: 'idle', distance, claimed: false };
      return { phase: distance >= THRESHOLD ? 'armed' : 'pulling', distance, claimed: true };
    },
    release: () => {
      const armed = distance >= THRESHOLD;
      reset();
      return armed;
    },
    cancel: reset,
  };
}

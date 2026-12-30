import * as React from 'react';

import type { StageFailReason } from './MediaStage.base';

/** The value of the last render, for a callback that must not restart anything when it changes. */
export function useLatest<T>(value: T): React.RefObject<T> {
  const latest = React.useRef(value);
  React.useLayoutEffect(() => {
    latest.current = value;
  });
  return latest;
}

/**
 * The verdict of ONE ATTEMPT: the first failure wins and every later one is
 * dropped. A component calls it under a `key` made of its source, so a new source
 * starts with a clean slate and nothing of the old one reaches `onFail`.
 */
export function useAttempt(onFail: ((reason: StageFailReason) => void) | undefined): {
  over: boolean;
  fail: (reason: StageFailReason) => void;
} {
  const [over, setOver] = React.useState(false);
  const reported = React.useRef(false);
  const latest = useLatest(onFail);
  const fail = React.useCallback(
    (reason: StageFailReason) => {
      if (reported.current) return;
      reported.current = true;
      setOver(true);
      latest.current?.(reason);
    },
    [latest],
  );
  return { over, fail };
}

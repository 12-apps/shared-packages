import * as React from 'react';

import { useTimedSteps, type TimedFill } from './Progress.timed';

/** React warns about a layout effect on a server, where there is no bar to seek. */
const useBrowserLayoutEffect = typeof document === 'undefined' ? React.useEffect : React.useLayoutEffect;

const fillOf = (root: HTMLElement | null): Animation | undefined =>
  root?.querySelector('.MuiLinearProgress-bar')?.getAnimations?.()[0];

/**
 * Keeps the place of a bar that fills by itself when `fillMs` changes. The CSS
 * animation remembers the TIME it ran, so another duration alone would move the
 * bar: it is sought once to the share already filled, before the next paint.
 *
 * Under `display: none` there is no animation, and the bar shown again runs a
 * new one from the start: `animationstart` says which one is on screen.
 */
export function useFillPlace(fillMs: TimedFill['fillMs']): {
  ref: React.RefObject<HTMLSpanElement | null>;
  steps: number;
} {
  const ref = React.useRef<HTMLSpanElement>(null);
  const at = React.useRef(0);

  useBrowserLayoutEffect(() => {
    if (fillMs === undefined) return undefined;
    const root = ref.current;
    let run = fillOf(root);
    if (run && at.current > 0) run.currentTime = at.current * fillMs;
    const follow = () => {
      run = fillOf(root);
    };
    root?.addEventListener('animationstart', follow);
    return () => {
      root?.removeEventListener('animationstart', follow);
      // Held, not looked up here: a bar that now has a `value` has lost its animation already.
      const time = run?.currentTime;
      if (typeof time === 'number') at.current = fillMs > 0 ? Math.min(1, time / fillMs) : 1;
    };
  }, [fillMs]);

  return { ref, steps: useTimedSteps(fillMs) };
}

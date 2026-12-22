import * as React from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * WHETHER THE PERSON ASKED THE DEVICE FOR LESS MOTION.
 *
 * `prefers-reduced-motion`, as React Native answers it: a promise for the
 * setting now and an event for each later change. Until the promise settles the
 * answer is `true`: something drawn in the first frame stands still rather than
 * moving for a person who asked it not to. A change that comes before that first
 * answer is the newer of the two, so it stays. A platform that refuses to answer
 * leaves `true`, until a change says otherwise.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(true);

  React.useEffect(() => {
    let waiting = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(
      (enabled) => {
        if (waiting) setReduced(enabled);
      },
      () => undefined,
    );
    const follow = (enabled: boolean): void => {
      waiting = false;
      setReduced(enabled);
    };
    // `undefined` under react-native-web where the browser has no `matchMedia`.
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', follow) as
      | { remove: () => void }
      | undefined;
    return () => {
      waiting = false;
      subscription?.remove();
    };
  }, []);

  return reduced;
}

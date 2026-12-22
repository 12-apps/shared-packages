import * as React from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * WHETHER THE PERSON ASKED THE DEVICE FOR LESS MOTION.
 *
 * `prefers-reduced-motion`, as React Native answers it: a promise for the
 * setting now and an event for each later change. Until the promise settles the
 * answer is `true`: something drawn in the first frame stands still rather than
 * moving for a person who asked it not to. A platform that refuses to answer
 * leaves `true`, until a change says otherwise.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(true);

  React.useEffect(() => {
    // The first answer is older than any change heard before it, so a change ends the wait for it.
    let awaited = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(
      (enabled) => {
        if (awaited) setReduced(enabled);
      },
      () => undefined,
    );
    const follow = (enabled: boolean): void => {
      awaited = false;
      setReduced(enabled);
    };
    // `undefined` under react-native-web where the browser has no `matchMedia`.
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', follow) as
      | { remove: () => void }
      | undefined;
    return () => {
      awaited = false;
      subscription?.remove();
    };
  }, []);

  return reduced;
}

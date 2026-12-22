import * as React from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * WHETHER THE PERSON ASKED THE DEVICE FOR LESS MOTION.
 *
 * `prefers-reduced-motion`, as React Native answers it: a promise for the
 * setting now and an event for each later change. Until the promise settles the
 * answer is `true`: something drawn in the first frame stands still rather than
 * moving for a person who asked it not to.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(true);

  React.useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (mounted) setReduced(enabled);
    });
    // `undefined` under react-native-web where the browser has no `matchMedia`.
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced) as
      | { remove: () => void }
      | undefined;
    return () => {
      mounted = false;
      subscription?.remove();
    };
  }, []);

  return reduced;
}

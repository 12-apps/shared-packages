import * as React from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Whether the reader asked the system for less motion: the web's
 * `prefers-reduced-motion`. `false` until the platform answers, which it does
 * once, right after the mount, and again whenever the setting changes. A change
 * that comes before that first answer is the newer of the two, so it stays. A
 * platform that refuses to answer leaves `false`.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    let waiting = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(
      (value) => {
        if (waiting) setReduced(value);
      },
      () => undefined,
    );
    const follow = (value: boolean): void => {
      waiting = false;
      setReduced(value);
    };
    // react-native-web returns nothing where the browser has no `matchMedia`.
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

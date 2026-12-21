import * as React from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Whether the reader asked the system for less motion: the web's
 * `prefers-reduced-motion`. `false` until the platform answers, which it does
 * once, right after the mount, and again whenever the setting changes.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (mounted) setReduced(value);
    });
    // react-native-web returns nothing where the browser has no `matchMedia`.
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

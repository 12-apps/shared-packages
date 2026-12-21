import * as React from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Whether the person asked the system for less motion, followed while it
 * changes: what `prefers-reduced-motion` is on the web. The first answer comes
 * a moment after mount, so nothing should animate ON mount because of it.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);

  React.useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (mounted) setReduced(enabled);
    });
    // react-native-web returns nothing here where there is no `matchMedia`.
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

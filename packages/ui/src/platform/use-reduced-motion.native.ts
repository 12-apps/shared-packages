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
    // The first answer, unless a change already told us more, or nobody listens.
    let awaited = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (awaited) setReduced(enabled);
    });
    const follow = (enabled: boolean) => {
      awaited = false;
      setReduced(enabled);
    };
    // react-native-web returns nothing here where there is no `matchMedia`.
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

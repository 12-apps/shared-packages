import * as React from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Whether the person asked the system for less motion, followed while it
 * changes; `null` until the system's first answer, which comes a moment after
 * mount. For what would animate on mount, and must not before the answer.
 */
export function useReducedMotionAnswer(): boolean | null {
  const [reduced, setReduced] = React.useState<boolean | null>(null);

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

/**
 * What `prefers-reduced-motion` is on the web: {@link useReducedMotionAnswer},
 * with `false` before the first answer, so nothing should animate ON mount
 * because of it.
 */
export const useReducedMotion = (): boolean => useReducedMotionAnswer() ?? false;

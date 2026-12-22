import * as React from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Whether the person asked for less motion (`prefers-reduced-motion` in a
 * browser, the system setting on a device), kept up to date. It answers `true`
 * until the setting is read, so nothing moves before the answer is known.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(true);

  React.useEffect(() => {
    let mounted = true;
    const apply = (value: boolean): void => {
      if (mounted) setReduced(value);
    };
    AccessibilityInfo.isReduceMotionEnabled().then(apply, () => undefined);
    // react-native-web returns nothing where the browser has no `matchMedia`.
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', apply) as { remove: () => void } | undefined;
    return () => {
      mounted = false;
      subscription?.remove();
    };
  }, []);

  return reduced;
}

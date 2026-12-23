import * as React from 'react';
import { View } from 'react-native';

import type { TutorialTargetProps } from './TutorialOverlay.types.native';
import { byWhatItHolds, type InlineLevel } from '../../../platform/inline-level';
import type { MeasurableNode } from '../../../platform/use-anchored-panel.native';

/** The views wrapped in a `TutorialTarget`, by their key; the last one mounted under a key wins. */
const registered = new Map<string, MeasurableNode>();

/** The view a step's `target` key names now, if one is mounted. */
export const tutorialTargetOf = (target: string | undefined): MeasurableNode | null =>
  (target === undefined ? undefined : registered.get(target)) ?? null;

/**
 * WHAT A NATIVE TOUR STEP POINTS AT: the web's step names a CSS selector,
 * which React Native has no document to resolve. Wrap the view in this and
 * name its `target` in the step; the overlay measures it in the window on
 * every frame it is shown. It draws a plain column round its children, kept
 * as a real view (`collapsable={false}`) so Android can measure it.
 */
export function TutorialTarget({ target, children }: TutorialTargetProps): React.JSX.Element {
  const ref = React.useRef<View>(null);
  React.useEffect(() => {
    const node = ref.current as MeasurableNode | null;
    if (node === null) return undefined;
    registered.set(target, node);
    return () => {
      if (registered.get(target) === node) registered.delete(target);
    };
  }, [target]);
  return (
    <View ref={ref} collapsable={false}>
      {children}
    </View>
  );
}

(TutorialTarget as InlineLevel).inlineLevel = byWhatItHolds;

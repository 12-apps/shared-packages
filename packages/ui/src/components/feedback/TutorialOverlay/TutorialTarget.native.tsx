import * as React from 'react';
import { StyleSheet, View } from 'react-native';

import type { TutorialTargetProps } from './TutorialOverlay.types.native';
import { useKeptNode } from '../../../platform/control-press';
import { byWhatItHolds, type InlineLevel } from '../../../platform/inline-level';
import type { MeasurableNode } from '../../../platform/use-anchored-panel.native';

/** The views wrapped in a `TutorialTarget`, by their key; the last one mounted under a key wins. */
const registered = new Map<string, MeasurableNode>();

/** The view a step's `target` key names now, if one is mounted. */
export const tutorialTargetOf = (target: string | undefined): MeasurableNode | null =>
  (target === undefined ? undefined : registered.get(target)) ?? null;

type HeldChild = React.ReactElement<{ ref?: React.Ref<View>; collapsable?: boolean }>;

/** One element that can be handed a ref: a fragment cannot, and text or a list has no element to hand it to. */
const heldAlone = (children: React.ReactNode): HeldChild | null =>
  React.isValidElement(children) && children.type !== React.Fragment ? (children as HeldChild) : null;

/**
 * WHAT A NATIVE TOUR STEP POINTS AT: the web's step names a CSS selector,
 * which React Native has no document to resolve. Wrap the view in this and
 * name its `target` in the step; the overlay measures it in the window on
 * every frame it is shown. The box measured is the child's own: one element
 * is given the ref itself (beside its own ref), kept a real view
 * (`collapsable={false}`) so Android can measure it, and laid out as it would
 * be with no target round it, so a 105 px button is ringed at 105 px. Text,
 * a fragment or several children get a view that hugs them instead.
 */
export function TutorialTarget({ target, children }: TutorialTargetProps): React.JSX.Element {
  const node = React.useRef<View | null>(null);
  const child = heldAlone(children);
  const ref = useKeptNode(node, child?.props.ref);
  // Every commit, before any effect: a step shown in the same commit finds its target, and a child that swapped its view is measured anew.
  React.useLayoutEffect(() => {
    const kept = node.current as MeasurableNode | null;
    if (kept === null) return undefined;
    registered.set(target, kept);
    return () => {
      if (registered.get(target) === kept) registered.delete(target);
    };
  });
  if (child !== null) return React.cloneElement(child, { ref, collapsable: false });
  return (
    <View ref={ref} collapsable={false} style={styles.hugging}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  /** As wide as what it holds, not as its column. */
  hugging: { alignSelf: 'flex-start' },
});

(TutorialTarget as InlineLevel).inlineLevel = byWhatItHolds;

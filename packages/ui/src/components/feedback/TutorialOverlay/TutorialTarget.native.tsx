import * as React from 'react';
import { View } from 'react-native';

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
 * every frame it is shown.
 *
 * Only a single element child that passes its ref on to its view (every
 * `@12-apps/ui` component does, as `forwardRef` or React 19's `ref` prop) is
 * ringed at its own size: it is given the ref itself, beside its own, kept a
 * real view (`collapsable={false}`) so Android can measure it, and laid out
 * as it would be with no target round it, so a 105 px button is ringed at
 * 105 px. Anything else (text, a fragment, several children, or a component
 * that keeps the ref to itself, found after the first commit) is held in a
 * plain view that takes the place its parent gives it, and that view is ringed.
 */
export function TutorialTarget({ target, children }: TutorialTargetProps): React.JSX.Element {
  const node = React.useRef<View | null>(null);
  const [kept, setKept] = React.useState(false);
  const child = kept ? null : heldAlone(children);
  const ref = useKeptNode(node, child?.props.ref);
  // Every commit, before any effect: a step shown in the same commit finds its target, and a child that swapped its view is measured anew.
  React.useLayoutEffect(() => {
    const held = node.current as MeasurableNode | null;
    if (held === null) {
      // The child was handed the ref and gave no view back: hold it in a view of our own, from the next render on.
      if (child !== null) setKept(true);
      return undefined;
    }
    registered.set(target, held);
    return () => {
      if (registered.get(target) === held) registered.delete(target);
    };
  });
  if (child !== null) return React.cloneElement(child, { ref, collapsable: false });
  return (
    <View ref={ref} collapsable={false}>
      {children}
    </View>
  );
}

(TutorialTarget as InlineLevel).inlineLevel = byWhatItHolds;

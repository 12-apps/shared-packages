import type * as React from 'react';

import type { TutorialOverlayBaseProps, TutorialStepBase } from './TutorialOverlay.base';
import type { MeasurableNode } from '../../../platform/use-anchored-panel.native';

export type { TutorialPosition } from './TutorialOverlay.base';

/**
 * A native step. React Native has no selector to look a view up by, so the
 * step names its target by the `target` key a `TutorialTarget` registers, or
 * hands the view itself as `targetRef`; the ref wins when both are given.
 */
export interface TutorialStep extends TutorialStepBase {
  /** The `target` of the `TutorialTarget` round the view to highlight. */
  target?: string;
  /** The view to highlight, for one the caller holds a ref to already. */
  targetRef?: React.RefObject<MeasurableNode | null>;
}

export interface TutorialOverlayProps extends TutorialOverlayBaseProps {
  steps: TutorialStep[];
}

export interface TutorialTargetProps {
  /** The key a step names in its `target`. */
  target: string;
  children?: React.ReactNode;
}

import type { TutorialStep } from './TutorialOverlay.types.native';
import { tutorialTargetOf } from './TutorialTarget.native';

export { TutorialOverlay } from './TutorialOverlay.native';
export { TutorialTarget } from './TutorialTarget.native';
export type {
  TutorialOverlayProps,
  TutorialPosition,
  TutorialStep,
  TutorialTargetProps,
} from './TutorialOverlay.types.native';

/** Can the overlay resolve this step on the current platform? */
export const hasTutorialTarget = (step: TutorialStep): boolean =>
  Boolean(step.targetRef?.current ?? tutorialTargetOf(step.target));

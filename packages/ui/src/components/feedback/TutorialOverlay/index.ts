import type { TutorialStep } from './TutorialOverlay.types';

export { TutorialOverlay } from './TutorialOverlay';
export type { TutorialOverlayProps, TutorialStep } from './TutorialOverlay.types';

/** Can the overlay resolve this step on the current platform? */
export const hasTutorialTarget = (step: TutorialStep): boolean =>
  typeof document !== 'undefined' && Boolean(document.querySelector(step.target));

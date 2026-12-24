import type { TutorialOverlayBaseProps, TutorialStepBase } from './TutorialOverlay.base';

// Component types
export interface TutorialStep extends TutorialStepBase {
  target: string; // CSS selector
}

export interface TutorialOverlayProps extends TutorialOverlayBaseProps {
  steps: TutorialStep[];
}

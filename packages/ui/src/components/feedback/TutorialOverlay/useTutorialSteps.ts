import { useCallback, useState } from 'react';

import type { TutorialStepBase } from './TutorialOverlay.base';

/**
 * WHICH STEP THE TOUR IS ON, AND ITS VERBS — React alone, so the web hook
 * (`TutorialOverlay.hooks.ts`) and the native overlay share it.
 */
export const useTutorialSteps = <S extends TutorialStepBase>({
  steps,
  initialStep,
  onComplete,
  onSkip,
  onStepComplete,
}: {
  steps: S[];
  initialStep: number;
  onComplete?: () => void;
  onSkip?: () => void;
  onStepComplete?: (stepId: string) => void;
}) => {
  const [currentStep, setCurrentStep] = useState(initialStep);

  const handleNext = useCallback(() => {
    const currentStepId = steps[currentStep]?.id;
    if (currentStepId) onStepComplete?.(currentStepId);

    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
      return;
    }

    onComplete?.();
  }, [currentStep, steps, onComplete, onStepComplete]);

  const handlePrev = useCallback(() => {
    setCurrentStep((step) => Math.max(step - 1, 0));
  }, []);

  const handleSkip = useCallback(() => {
    onSkip?.();
  }, [onSkip]);

  const handleRestart = useCallback(() => {
    setCurrentStep(0);
  }, []);

  return {
    currentStep,
    currentStepData: steps[currentStep] as S | undefined,
    isLastStep: currentStep === steps.length - 1,
    progress: ((currentStep + 1) / steps.length) * 100,
    handleNext,
    handlePrev,
    handleSkip,
    handleRestart,
  };
};

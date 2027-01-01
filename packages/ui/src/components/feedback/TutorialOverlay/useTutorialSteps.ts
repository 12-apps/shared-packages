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
  onNavigate,
}: {
  steps: S[];
  initialStep: number;
  onComplete?: () => void;
  onSkip?: () => void;
  onNavigate?: (index: number) => void;
  onStepComplete?: (stepId: string) => void;
}) => {
  const [currentStep, setCurrentStep] = useState(initialStep);

  const navigate = onNavigate ?? setCurrentStep;

  const handleNext = useCallback(() => {
    const currentStepId = steps[currentStep]?.id;
    if (currentStepId) onStepComplete?.(currentStepId);

    if (currentStep < steps.length - 1) {
      navigate(currentStep + 1);
      return;
    }

    onComplete?.();
  }, [currentStep, steps, onComplete, onStepComplete, navigate]);

  const handlePrev = useCallback(() => {
    if (currentStep > 0) navigate(currentStep - 1);
  }, [currentStep, navigate]);

  const handleSkip = useCallback(() => {
    onSkip?.();
  }, [onSkip]);

  const handleRestart = useCallback(() => {
    navigate(0);
  }, [navigate]);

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

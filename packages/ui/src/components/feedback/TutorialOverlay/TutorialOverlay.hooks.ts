import { useTheme } from '@mui/material/styles/index.js';
import { useEffect, useRef, useState } from 'react';

import { remPx } from '../../../tokens/relative';

import { calculateTooltipPosition, getElementBounds } from './TutorialOverlay.geometry';
import { TUTORIAL_METRICS } from './TutorialOverlay.metrics';
import type { TutorialOverlayProps } from './TutorialOverlay.types';
import { useTutorialSteps } from './useTutorialSteps';

// Tracks the highlighted element's box, re-measuring on resize and scroll. Scroll
// is captured (third argument true) so it fires for any scrolling ancestor, not
// just the window.
const useTargetBounds = ({
  active,
  target,
  onTargetLost,
}: {
  active: boolean;
  target?: string;
  onTargetLost?: () => void;
}) => {
  const [targetBounds, setTargetBounds] = useState<globalThis.DOMRect | null>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (!active || !target) return;

    const updateBounds = () => {
      const bounds = getElementBounds(target);
      setTargetBounds(bounds);
      setIsVisible(Boolean(bounds));
    };

    updateBounds();
    const observer = onTargetLost && new MutationObserver((_, subscription) => {
      if (document.querySelector(target)) return;
      subscription.disconnect();
      onTargetLost();
    });
    if (document.querySelector(target)) observer?.observe(document.body, { childList: true, subtree: true });
    else onTargetLost?.();

    window.addEventListener('resize', updateBounds);
    window.addEventListener('scroll', updateBounds, true);

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateBounds);
      window.removeEventListener('scroll', updateBounds, true);
    };
  }, [active, target, onTargetLost]);

  return { targetBounds, isVisible };
};

// Places the tooltip against the measured target once both boxes are known.
const useTooltipPlacement = ({
  targetBounds,
  isVisible,
  preferredPosition,
}: {
  targetBounds: globalThis.DOMRect | null;
  isVisible: boolean;
  preferredPosition?: string;
}) => {
  const theme = useTheme();
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [tooltipPosition, setTooltipPosition] = useState({ top: 0, left: 0 });
  const [actualPlacement, setActualPlacement] = useState<string>('bottom');

  useEffect(() => {
    if (!targetBounds || !tooltipRef.current || !isVisible) return;

    const { position, placement } = calculateTooltipPosition(
      targetBounds,
      tooltipRef.current.getBoundingClientRect(),
      preferredPosition || 'auto',
      remPx(theme, TUTORIAL_METRICS.edge),
    );

    setTooltipPosition(position);
    setActualPlacement(placement);
  }, [targetBounds, isVisible, preferredPosition, theme]);

  return { tooltipRef, tooltipPosition, actualPlacement };
};

function handlesOwnArrows(target: EventTarget | null) {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest(
    'input, textarea, select, [contenteditable], [role="textbox"], [role="combobox"], [role="slider"], [role="spinbutton"], [role="listbox"], [role="grid"]',
  ));
}

// Arrow keys step through the tour, Escape skips it.
const useTutorialKeyboard = ({
  enabled,
  onNext,
  onPrev,
  onSkip,
}: {
  enabled: boolean;
  onNext?: () => void;
  onPrev: () => void;
  onSkip: () => void;
}) => {
  useEffect(() => {
    if (!enabled) return;

    const handleKeyPress = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      if (e.key !== 'Escape' && handlesOwnArrows(e.target)) return;
      switch (e.key) {
        case 'ArrowLeft':
          onPrev();
          break;
        case 'ArrowRight':
          onNext?.();
          break;
        case 'Escape':
          onSkip();
          break;
      }
    };

    window.addEventListener('keydown', handleKeyPress);
    return () => window.removeEventListener('keydown', handleKeyPress);
  }, [enabled, onNext, onPrev, onSkip]);
};

export const useTutorialOverlay = ({
  steps,
  initialStep,
  active,
  allowKeyboardNavigation,
  onComplete,
  onSkip,
  onStepComplete,
  onNavigate,
  onTargetLost,
}: {
  steps: TutorialOverlayProps['steps'];
  initialStep: number;
  active: boolean;
  allowKeyboardNavigation: boolean;
  onComplete?: () => void;
  onSkip?: () => void;
  onTargetLost?: () => void;
  onNavigate?: (index: number) => void;
  onStepComplete?: (stepId: string) => void;
}) => {
  const { currentStep, currentStepData, isLastStep, progress, handleNext, handlePrev, handleSkip, handleRestart } =
    useTutorialSteps({ steps, initialStep, onComplete, onSkip, onStepComplete, onNavigate });

  const { targetBounds, isVisible } = useTargetBounds({
    active,
    target: currentStepData?.target,
    onTargetLost,
  });

  const { tooltipRef, tooltipPosition, actualPlacement } = useTooltipPlacement({
    targetBounds,
    isVisible,
    preferredPosition: currentStepData?.position,
  });

  useTutorialKeyboard({
    enabled: allowKeyboardNavigation && active,
    onNext: currentStepData?.requiresAction && !isLastStep ? undefined : handleNext,
    onPrev: handlePrev,
    onSkip: handleSkip,
  });

  return {
    currentStep,
    currentStepData,
    isLastStep,
    isVisible,
    targetBounds,
    tooltipRef,
    tooltipPosition,
    actualPlacement,
    progress,
    handleNext,
    handlePrev,
    handleSkip,
    handleRestart,
  };
};

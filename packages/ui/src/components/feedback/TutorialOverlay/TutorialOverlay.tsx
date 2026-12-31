import Box from '@mui/material/Box/index.js';
import Fade from '@mui/material/Fade/index.js';
import LinearProgress from '@mui/material/LinearProgress/index.js';
import Paper from '@mui/material/Paper/index.js';
import FocusTrap from '@mui/material/Unstable_TrapFocus/index.js';
import Portal from '@mui/material/Portal/index.js';
import { alpha, keyframes, styled } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React from 'react';
import { asPage } from '../../../platform/as-page';

import { scrim, sheen } from '../../../tokens/ink';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import { rem, remPx, rems } from '../../../tokens/relative';

import { dimsThePage, resolveTutorialProps, ringsTheTarget } from './TutorialOverlay.base';
import { useTutorialOverlay } from './TutorialOverlay.hooks';
import { TUTORIAL_METRICS as M } from './TutorialOverlay.metrics';
import { TutorialStepBody } from './TutorialStepBody';
import type { TutorialOverlayProps } from './TutorialOverlay.types';

// Animation keyframes — the ring's sheen is the absolute white; its reach follows the type scale.
const pulseAnimation = (theme: Theme) => keyframes`
  0% {
    box-shadow: 0 0 0 0 ${alpha(ABSOLUTE_INK.white, M.pulse.opacity)};
  }
  ${Math.round(M.pulse.fadeAt * 100)}% {
    box-shadow: 0 0 0 ${rem(theme, M.pulse.spread)} ${alpha(ABSOLUTE_INK.white, 0)};
  }
  100% {
    box-shadow: 0 0 0 0 ${alpha(ABSOLUTE_INK.white, 0)};
  }
`;

const floatAnimation = (theme: Theme) => keyframes`
  0%, 100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(${rem(theme, M.float.lift)});
  }
`;

// Styled components
const Overlay = styled(Box, {
  shouldForwardProp: (prop) => prop !== 'allowClickThrough' })<{ allowClickThrough?: boolean }>(({ theme, allowClickThrough }) => ({
  position: 'fixed',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  zIndex: theme.zIndex.modal + M.zAbove.overlay,
  pointerEvents: allowClickThrough ? 'none' : 'auto',
  transition: 'opacity 0.3s ease' }));

const Backdrop = styled(Box)(({ theme }) => ({
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  background: scrim(theme, M.scrim),
  backdropFilter: `blur(${rem(theme, 2)})` }));

const Spotlight = styled(Box, {
  shouldForwardProp: (prop) => prop !== 'bounds' && prop !== 'padding' })<{ bounds: globalThis.DOMRect; padding: number }>(({ theme, bounds, padding }) => {
  // `bounds` is the target's measured rect; the design-px clearance joins it as px.
  const clearance = remPx(theme, padding);
  return {
    position: 'absolute',
    top: bounds.top - clearance,
    left: bounds.left - clearance,
    width: bounds.width + clearance * 2,
    height: bounds.height + clearance * 2,
    borderRadius: rem(theme, M.ringRadius),
    border: `${rem(theme, M.ringBorder)} solid ${sheen(theme, M.ringSheen)}`,
    animation: `${pulseAnimation(theme)} ${M.pulse.durationMs / 1000}s infinite`,
    pointerEvents: 'none',
    '&::before': {
      content: '""',
      position: 'absolute',
      inset: rem(theme, -M.ringBorder),
      borderRadius: rem(theme, M.ringRadius),
      background: 'transparent',
      boxShadow: `${rems(theme, 0, 0, 0, 9999)} ${scrim(theme, M.scrim)}` } };
});

const TooltipContainer = styled(Paper, {
  shouldForwardProp: (prop) => prop !== 'placement' })<{ placement: string }>(({ theme, placement }) => ({
  position: 'absolute',
  // 360 on desktop; on a phone, the viewport less the 16px the placement keeps
  // clear on each side (`calculateTooltipPosition`).
  maxWidth: `min(${rem(theme, M.cardMaxWidth)}, calc(100vw - ${rem(theme, M.edge * 2)}))`,
  boxSizing: 'border-box',
  '& .MuiButtonBase-root': { minHeight: rem(theme, M.controlMin), minWidth: rem(theme, M.controlMin) },
  padding: theme.spacing(3),
  background: `linear-gradient(135deg, ${alpha(theme.palette.background.paper, 0.98)} 0%, ${alpha(theme.palette.background.paper, 0.95)} 100%)`,
  backdropFilter: `blur(${rem(theme, 20)})`,
  WebkitBackdropFilter: `blur(${rem(theme, 20)})`,
  border: `1px solid ${alpha(theme.palette.divider, 0.18)}`,
  boxShadow: theme.shadows[12],
  animation: `${floatAnimation(theme)} ${M.float.durationMs / 1000}s ease-in-out infinite`,
  pointerEvents: 'auto',
  zIndex: theme.zIndex.modal + M.zAbove.card,
  '&::before': {
    content: '""',
    position: 'absolute',
    width: rem(theme, M.arrow),
    height: rem(theme, M.arrow),
    background: 'inherit',
    transform: 'rotate(45deg)',
    border: 'inherit',
    ...(placement === 'top' && {
      bottom: rem(theme, -M.arrowOut),
      left: '50%',
      marginLeft: rem(theme, -M.arrow / 2),
      borderTop: 'none',
      borderLeft: 'none' }),
    ...(placement === 'bottom' && {
      top: rem(theme, -M.arrowOut),
      left: '50%',
      marginLeft: rem(theme, -M.arrow / 2),
      borderBottom: 'none',
      borderRight: 'none' }),
    ...(placement === 'left' && {
      right: rem(theme, -M.arrowOut),
      top: '50%',
      marginTop: rem(theme, -M.arrow / 2),
      borderLeft: 'none',
      borderBottom: 'none' }),
    ...(placement === 'right' && {
      left: rem(theme, -M.arrowOut),
      top: '50%',
      marginTop: rem(theme, -M.arrow / 2),
      borderRight: 'none',
      borderTop: 'none' }) } }));

const ProgressBar = styled(LinearProgress)(({ theme }) => ({
  position: 'fixed',
  top: 0,
  left: 0,
  right: 0,
  height: rem(theme, M.progressHeight),
  zIndex: theme.zIndex.modal + M.zAbove.progress,
  '& .MuiLinearProgress-bar': {
    background: `linear-gradient(90deg, ${theme.palette.primary.main} 0%, ${theme.palette.primary.light} 100%)` } }));

// The dimming layer and the cut-out over the highlighted element. Local because
// Backdrop and Spotlight cannot cross a module boundary (TS2742).
const TutorialLayers: React.FC<{
  variant: TutorialOverlayProps['variant'];
  targetBounds: globalThis.DOMRect | null;
  isVisible: boolean;
  spotlightPadding?: number;
}> = ({ variant, targetBounds, isVisible, spotlightPadding }) => {
  const isSpotlight = ringsTheTarget(variant);
  const dimmed = dimsThePage(variant);

  return (
    <>
      {dimmed && <Backdrop />}
      {targetBounds && isVisible && isSpotlight && (
        <Spotlight
          bounds={targetBounds}
          padding={spotlightPadding || M.spotlightPadding}
          data-testid="tutorial-highlight"
        />
      )}
    </>
  );
};

// The positioned card. Local because TooltipContainer cannot cross a module
// boundary (TS2742).
const TutorialTooltip: React.FC<{
  tutorial: ReturnType<typeof useTutorialOverlay> & {
    currentStepData: TutorialOverlayProps['steps'][number];
  };
  steps: TutorialOverlayProps['steps'];
  allowSkip: boolean;
  showProgress: boolean;
  animated: boolean;
  requiresActionBeforeNext: boolean;
  copy: TutorialOverlayProps['copy'];
}> = ({
  tutorial,
  steps,
  allowSkip,
  showProgress,
  animated,
  requiresActionBeforeNext,
  copy,
}) => (
        <Fade in={tutorial.isVisible} timeout={animated ? M.fadeMs : 0}>
          <TooltipContainer
            ref={tutorial.tooltipRef}
            placement={tutorial.actualPlacement}
            elevation={12}
            style={{
              top: tutorial.tooltipPosition.top,
              left: tutorial.tooltipPosition.left,
              animation: animated ? undefined : 'none' }}
            role="dialog"
            aria-labelledby={`tutorial-title-${tutorial.currentStep}`}
            aria-describedby={`tutorial-content-${tutorial.currentStep}`}
            data-testid={`tutorial-step-${tutorial.currentStep}`}
          >
            <TutorialStepBody
              copy={copy}
              step={tutorial.currentStepData}
              currentStep={tutorial.currentStep}
              stepCount={steps.length}
              progress={tutorial.progress}
              isLastStep={tutorial.isLastStep}
              allowSkip={allowSkip}
              showProgress={showProgress}
              requiresActionBeforeNext={requiresActionBeforeNext}
              onNext={tutorial.handleNext}
              onPrev={tutorial.handlePrev}
              onSkip={tutorial.handleSkip}
              onRestart={tutorial.handleRestart}
            />
          </TooltipContainer>
        </Fade>
);

export const TutorialOverlay = asPage(function TutorialOverlay(componentProps: TutorialOverlayProps) {
  const {
    copy,
    steps,
    onComplete,
    onSkip,
    onStepComplete,
    onNavigate,
    initialStep,
    active,
    showProgress,
    allowKeyboardNavigation,
    allowClickThrough,
    variant,
    allowSkip,
    animated } = resolveTutorialProps(componentProps);

  const tutorial = useTutorialOverlay({
    steps,
    initialStep,
    active,
    allowKeyboardNavigation,
    onComplete,
    onSkip,
    onNavigate,
    onTargetLost: componentProps.onTargetLost,
    onStepComplete });
  const { currentStepData, isLastStep, isVisible, targetBounds, progress } = tutorial;

  const onShown = componentProps.onShown;
  React.useEffect(() => {
    if (active && isVisible) onShown?.();
  }, [active, isVisible, onShown]);

  const requiresActionBeforeNext = Boolean(currentStepData?.requiresAction) && !isLastStep;

  if (!active || !currentStepData) return null;

  // Handle empty steps array
  if (steps.length === 0) return null;

  // A step asking the user to interact must let its target receive both pointer and keyboard input.
  const interactive = allowClickThrough || Boolean(currentStepData.requiresAction);

  return (
    <Portal>
      <FocusTrap open={isVisible && !interactive}>
      <Overlay tabIndex={-1} allowClickThrough={interactive} data-testid="tutorial-overlay">
        {showProgress && <ProgressBar variant="determinate" value={progress} />}

        <TutorialLayers
          variant={variant}
          targetBounds={targetBounds}
          isVisible={isVisible}
          spotlightPadding={currentStepData.spotlightPadding}
        />

        <TutorialTooltip
          copy={copy}
          tutorial={{ ...tutorial, currentStepData }}
          steps={steps}
          allowSkip={allowSkip}
          showProgress={showProgress}
          animated={animated}
          requiresActionBeforeNext={requiresActionBeforeNext}
        />
      </Overlay>
      </FocusTrap>
    </Portal>
  );
});

// Export default
export default TutorialOverlay;

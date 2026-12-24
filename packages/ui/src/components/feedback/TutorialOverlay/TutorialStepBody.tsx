import { EN_US_TUTORIAL_COPY } from '../../../en-US.feedback';
import CompleteIcon from '@mui/icons-material/CheckCircle';
import CloseIcon from '@mui/icons-material/Close';
import PrevIcon from '@mui/icons-material/NavigateBefore';
import NextIcon from '@mui/icons-material/NavigateNext';
import RestartIcon from '@mui/icons-material/Refresh';
import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import Stack from '@mui/material/Stack/index.js';
import Typography from '@mui/material/Typography/index.js';
import { alpha, styled } from '@mui/material/styles/index.js';
import React, {  } from 'react';

import { themeContrast } from '../../../tokens/contrast';
import { onMedia, uiInk } from '../../../tokens/ink';
import { rem } from '../../../tokens/relative';

import { finishInk } from './TutorialOverlay.base';
import { TUTORIAL_METRICS as M } from './TutorialOverlay.metrics';
import type { TutorialOverlayProps } from './TutorialOverlay.types';
import type { TutorialCopy } from '../../../copy';

// Animation keyframes

const StepIndicator = styled(Box)(({ theme }) => ({
  display: 'flex',
  gap: theme.spacing(1),
  marginTop: theme.spacing(2),
  marginBottom: theme.spacing(2) }));


const StepDot = styled(Box, {
  shouldForwardProp: (prop) => prop !== 'active' && prop !== 'completed' })<{ active?: boolean; completed?: boolean }>(({ theme, active, completed }) => ({
  width: rem(theme, M.dot),
  height: rem(theme, M.dot),
  borderRadius: '50%',
  background: completed
    ? theme.palette.success.main
    : active
      ? theme.palette.primary.main
      : alpha(theme.palette.text.primary, 0.3),
  transition: 'all 0.3s ease',
  ...(active && {
    transform: `scale(${M.activeDotScale})` }) }));

// Title, body copy, the step dots and the navigation row.

// The step's controls: skip/restart on the left, previous/next on the right.
// On a phone the row wraps rather than widening the card past the screen, and
// the second group keeps to the right edge when it drops to its own line. From
// `sm` up it stays one row, as it always was.
const TutorialStepNav: React.FC<{
  copy: TutorialCopy;
  currentStep: number;
  stepCount: number;
  isLastStep: boolean;
  allowSkip: boolean;
  requiresActionBeforeNext?: boolean;
  onNext: () => void;
  onPrev: () => void;
  onSkip: () => void;
  onRestart: () => void;
}> = ({
  copy,
  currentStep,
  stepCount,
  isLastStep,
  allowSkip,
  requiresActionBeforeNext,
  onNext,
  onPrev,
  onSkip,
  onRestart }) => (
        <Stack
          direction="row"
          spacing={1}
          useFlexGap
          justifyContent="space-between"
          sx={(theme) => ({ flexWrap: 'wrap', [theme.breakpoints.up('sm')]: { flexWrap: 'nowrap' } })}
          data-testid="tutorial-navigation"
        >
          <Stack direction="row" spacing={1}>
            {allowSkip && (
              <Button size="small" onClick={onSkip} variant="text">
                {copy.skip}
              </Button>
            )}
            {stepCount > 1 && (
              <IconButton
                size="small"
                onClick={onRestart}
                disabled={currentStep === 0}
                title={copy.restart}
              >
                <RestartIcon fontSize="small" />
              </IconButton>
            )}
          </Stack>

          <Stack direction="row" spacing={1} sx={{ ml: 'auto' }}>
            {stepCount > 1 && currentStep > 0 && (
              <Button
                size="small"
                startIcon={<PrevIcon />}
                onClick={onPrev}
                disabled={currentStep === 0}
                data-testid="tutorial-prev-button"
              >
                {copy.previous}
              </Button>
            )}

            {!isLastStep ? (
              <Button
                variant="contained"
                size="small"
                endIcon={<NextIcon />}
                onClick={onNext}
                disabled={requiresActionBeforeNext}
                title={requiresActionBeforeNext ? copy.requiresAction : ''}
                data-testid="tutorial-next-button"
              >
                {copy.next}
              </Button>
            ) : (
              <Button
                variant="contained"
                size="small"
                endIcon={<CompleteIcon />}
                onClick={onNext}
                sx={(theme) => {
                  const [from, to] = uiInk(theme).celebration.mint;
                  return { background: `linear-gradient(135deg, ${from} 0%, ${to} 100%)`, color: finishInk([from, to], themeContrast(theme).text) };
                }}
                data-testid="tutorial-finish-button"
              >
                {stepCount === 1 ? copy.complete : copy.finish}
              </Button>
            )}
          </Stack>
        </Stack>
);

const StepDots: React.FC<{ currentStep: number; stepCount: number }> = ({
  currentStep,
  stepCount }) => (
  <StepIndicator data-testid="tutorial-step-indicators">
    {Array.from({ length: stepCount }).map((_, index) => (
      <StepDot
        key={index}
        active={index === currentStep}
        completed={index < currentStep}
        data-testid={`tutorial-indicator-${index}`}
      />
    ))}
  </StepIndicator>
);

// Title, and the close button when skipping is allowed.
const TutorialStepHeader: React.FC<{
  title: React.ReactNode;
  currentStep: number;
  allowSkip: boolean;
  closeLabel: string;
  onSkip: () => void;
}> = ({ title, currentStep, allowSkip, closeLabel, onSkip }) => (
        <Box
          sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}
        >
          <Typography
            id={`tutorial-title-${currentStep}`}
            variant="h6"
            fontWeight="bold"
            sx={{ flex: 1 }}
            data-testid="tutorial-step-title"
          >
            {title}
          </Typography>
          {allowSkip && (
            <IconButton
              size="small"
              onClick={onSkip}
              sx={{ ml: 1, mt: -1, mr: -1 }}
              aria-label={closeLabel}
              data-testid="tutorial-close-button"
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          )}
        </Box>
);

export const TutorialStepBody: React.FC<{
  copy: TutorialCopy;
  step: TutorialOverlayProps['steps'][number];
  currentStep: number;
  stepCount: number;
  progress: number;
  isLastStep: boolean;
  allowSkip: boolean;
  showProgress: boolean;
  requiresActionBeforeNext?: boolean;
  onNext: () => void;
  onPrev: () => void;
  onSkip: () => void;
  onRestart: () => void;
}> = ({
  copy,
  step,
  currentStep,
  stepCount,
  progress: _progress,
  isLastStep,
  allowSkip,
  showProgress,
  requiresActionBeforeNext,
  onNext,
  onPrev,
  onSkip,
  onRestart }) => (
      <Stack spacing={2}>
        <TutorialStepHeader
          title={step.title}
          currentStep={currentStep}
          allowSkip={allowSkip}
          closeLabel={copy.close ?? EN_US_TUTORIAL_COPY.close}
          onSkip={onSkip}
        />

        <Typography
          id={`tutorial-content-${currentStep}`}
          variant="body2"
          color="text.secondary"
          data-testid="tutorial-step-content"
        >
          {step.content}
        </Typography>

        {showProgress && (
          <Typography variant="caption" color="text.secondary" align="center">
            {(copy.progress ?? EN_US_TUTORIAL_COPY.progress)(currentStep + 1, stepCount)}
          </Typography>
        )}

        {step.action && (
          <Button
            variant="contained"
            size="small"
            onClick={step.action.onClick}
            sx={(theme) => {
              const [from, to] = uiInk(theme).celebration.violet;
              return { background: `linear-gradient(135deg, ${from} 0%, ${to} 100%)`, color: onMedia(theme) };
            }}
          >
            {step.action.label}
          </Button>
        )}

        <StepDots currentStep={currentStep} stepCount={stepCount} />

        <TutorialStepNav
          copy={copy}
          currentStep={currentStep}
          stepCount={stepCount}
          isLastStep={isLastStep}
          allowSkip={allowSkip}
          requiresActionBeforeNext={requiresActionBeforeNext}
          onNext={onNext}
          onPrev={onPrev}
          onSkip={onSkip}
          onRestart={onRestart}
        />
      </Stack>
);

// Main component

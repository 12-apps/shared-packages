import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';

import Box from '@mui/material/Box/index.js';
import Chip from '@mui/material/Chip/index.js';
import Fade from '@mui/material/Fade/index.js';
import LinearProgress from '@mui/material/LinearProgress/index.js';
import Stack from '@mui/material/Stack/index.js';
import Typography from '@mui/material/Typography/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import { alpha, keyframes, styled, useTheme } from '@mui/material/styles/index.js';
import type { FC} from 'react';
import React, { useMemo } from 'react';

import { getStrengthIcon, SuggestionsList } from './PasswordStrength.helpers';
import {
  BAR,
  CONTAINER,
  DIAL,
  MOTION,
  PILL,
  REQUIREMENT,
  STEPS,
  stepStates,
  strengthBarShade,
  strengthTone,
} from './PasswordStrength.metrics';
import type { RequirementChecks } from './PasswordStrength.scoring';
import {
  buildSuggestions,
  calculatePasswordStrength,
  defaultRequirements,
  evaluateRequirements,
  getStrengthLabel,
  requirementRows,
} from './PasswordStrength.scoring';
import type { PasswordRequirements, PasswordStrengthProps } from './PasswordStrength.types';
import type { PasswordStrengthCopy } from '../../../copy';
import { OnPageTheme, themeOnFill } from '../../../provider/PageTheme';
import { tintOf } from '../../../tokens/declared-role';
import { rem, rems, sxRem } from '../../../tokens/relative';
import { roleRun } from '../../../tokens/role-run';

interface RequirementIconProps {
  met: boolean;
}
 const RequirementIcon: FC<RequirementIconProps> = ({ met }) => {
  return met ? (
    <CheckIcon data-testid="check-icon" />
  ) : (
    <CloseIcon data-testid="close-icon" />
  );
};

const CHANGE_SECONDS = `${MOTION.changeMs / 1000}s`;

// Animation keyframes
const pulseAnimation = keyframes`
  0%, 100% {
    opacity: 1;
  }
  50% {
    opacity: ${MOTION.pulseOpacity};
  }
`;

const slideInAnimation = (theme: Theme) => keyframes`
  from {
    transform: translateX(${rem(theme, MOTION.slideFrom)});
    opacity: 0;
  }
  to {
    transform: translateX(0);
    opacity: 1;
  }
`;

// Styled components
/** The two ends of the wash the meter is laid on, over whatever is behind it. */
const containerGround = ({ palette }: Theme): { fills: string[] } => ({
  fills: [alpha(palette.background.paper, CONTAINER.gradientFromAlpha), alpha(palette.background.paper, CONTAINER.gradientToAlpha)],
});

const StrengthContainer = styled(Box, {
  shouldForwardProp: (prop) => prop !== 'animated' })<{ animated?: boolean }>(({ theme, animated }) => ({
  width: '100%',
  padding: theme.spacing(2),
  color: themeOnFill(theme, containerGround(theme)).palette.text.primary,
  background: `linear-gradient(${CONTAINER.gradientDeg}deg, ${containerGround(theme).fills.join(', ')})`,
  backdropFilter: `blur(${rem(theme, 10)})`,
  WebkitBackdropFilter: `blur(${rem(theme, 10)})`,
  border: `1px solid ${alpha(theme.palette.divider, CONTAINER.borderAlpha)}`,
  borderRadius: theme.shape.borderRadius * 2,
  transition: animated ? `all ${CHANGE_SECONDS} ease` : 'none' }));

const StrengthBar = styled(LinearProgress, {
  shouldForwardProp: (prop) => prop !== 'strength' && prop !== 'animated' })<{ strength: number; animated?: boolean }>(({ theme, strength, animated }) => {
  const color = theme.palette[strengthTone(strength)][strengthBarShade(strength)];

  return {
    height: rem(theme, BAR.height),
    borderRadius: rem(theme, BAR.radius),
    backgroundColor: alpha(theme.palette.action.disabled, BAR.trackAlpha),
    '& .MuiLinearProgress-bar': {
      borderRadius: rem(theme, BAR.radius),
      background: `linear-gradient(90deg, ${color} 0%, ${alpha(color, BAR.fillEndAlpha)} 100%)`,
      transition: animated ? `all ${CHANGE_SECONDS} ease` : 'none',
      boxShadow: `0 ${rems(theme, 2, 8)} ${alpha(color, 0.3)}` } };
});

const RequirementItem = styled(Box, {
  shouldForwardProp: (prop) => prop !== 'met' && prop !== 'animated' })<{ met: boolean; animated?: boolean }>(({ theme, met, animated }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(1),
  padding: theme.spacing(0.75, 1),
  borderRadius: theme.shape.borderRadius,
  background: met
    ? alpha(tintOf(theme.palette.success), REQUIREMENT.metAlpha)
    : alpha(theme.palette.action.disabled, REQUIREMENT.unmetAlpha),
  transition: animated ? `all ${CHANGE_SECONDS} ease` : 'none',
  animation: animated ? `${slideInAnimation(theme)} ${CHANGE_SECONDS} ease` : 'none',
  '& svg': {
    fontSize: rem(theme, REQUIREMENT.iconSize),
    color: met ? theme.palette.success.main : theme.palette.text.disabled } }));

const StrengthLabel = styled(Chip, {
  shouldForwardProp: (prop) => prop !== 'strength' && prop !== 'animated' })<{ strength: number; animated?: boolean }>(({ theme, strength, animated }) => {
  const palette = theme.palette[strengthTone(strength)];

  return {
    background: alpha(tintOf(palette), PILL.backgroundAlpha),
    color: palette.main,
    border: `1px solid ${alpha(palette.main, PILL.borderAlpha)}`,
    fontWeight: PILL.fontWeight,
    animation: animated ? `${pulseAnimation} ${MOTION.pulseMs / 1000}s ease infinite` : 'none' };
});

const StepsContainer = styled(Box)(({ theme }) => ({
  display: 'flex',
  gap: theme.spacing(1),
  marginTop: theme.spacing(2) }));

/** A step's fill, from its signal's `main` to its `light`. */
const stepRun = (theme: Theme, signal: 'success' | 'warning'): string =>
  `linear-gradient(90deg, ${roleRun(theme, theme.palette[signal], ['main', 'light']).join(', ')})`;

const Step = styled(Box, {
  shouldForwardProp: (prop) => prop !== 'active' && prop !== 'completed' && prop !== 'animated' })<{ active: boolean; completed: boolean; animated?: boolean }>(
  ({ theme, active, completed, animated }) => ({
    flex: 1,
    height: rem(theme, STEPS.height),
    borderRadius: rem(theme, STEPS.radius),
    background: completed
      ? stepRun(theme, 'success')
      : active
        ? stepRun(theme, 'warning')
        : alpha(theme.palette.action.disabled, STEPS.idleAlpha),
    transition: animated ? `all ${CHANGE_SECONDS} ease` : 'none',
    boxShadow: completed ? `0 ${rems(theme, STEPS.shadowOffset, STEPS.shadowBlur)} ${alpha(theme.palette.success.main, STEPS.shadowAlpha)}` : 'none' }),
);

// The three indicator variants, out of the component body so the render keeps
// only its own layout branches.
const StrengthIndicator: React.FC<{
  variant: PasswordStrengthProps['variant'];
  strength: number;
  animated: boolean;
}> = ({ variant, strength, animated }) => {
  const theme = useTheme();

  switch (variant) {
    case 'circular':
      return (
        <Box sx={{ position: 'relative', display: 'inline-flex' }}>
          <Box
            sx={{
              width: sxRem(DIAL.size),
              height: sxRem(DIAL.size),
              borderRadius: '50%',
              background: `conic-gradient(
                ${theme.palette.success.main} 0deg ${strength * 3.6}deg,
                ${alpha(theme.palette.action.disabled, DIAL.trackAlpha)} ${strength * 3.6}deg 360deg
              )`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: `0 ${rems(theme, DIAL.shadowOffset, DIAL.shadowBlur)} ${alpha(theme.palette.success.main, strength / DIAL.shadowStrengthDivisor)}` }}
          >
            <Box
              sx={{
                width: sxRem(DIAL.centre),
                height: sxRem(DIAL.centre),
                borderRadius: '50%',
                background: theme.palette.background.paper,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexDirection: 'column' }}
            >
              <OnPageTheme>
                <Typography variant="h6" fontWeight="bold" color="text.primary">
                  {strength}%
                </Typography>
              </OnPageTheme>
            </Box>
          </Box>
        </Box>
      );

    case 'steps':
      return (
        <StepsContainer>
          {stepStates(strength).map((state, i) => (
            <Step key={i} active={state === 'active'} completed={state === 'completed'} animated={animated} />
          ))}
        </StepsContainer>
      );

    default:
      return <StrengthBar variant="determinate" value={strength} strength={strength} animated={animated} />;
  }
};

const StrengthHeading: React.FC<{
  copy: PasswordStrengthCopy;
  strength: number;
  hasValue: boolean;
  animated: boolean;
}> = ({ copy, strength, hasValue, animated }) => (
  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
    <Typography variant="body2" color="text.secondary">
      {copy.strengthHeading}
    </Typography>
    {hasValue && (
      <Fade in={true}>
        <StrengthLabel
          label={getStrengthLabel(strength, copy.bands)}
          icon={getStrengthIcon(strength)}
          size="small"
          strength={strength}
          animated={animated}
        />
      </Fade>
    )}
  </Box>
);

// One row per enabled requirement. Previously five near-identical JSX blocks,
// each with its own `requirements.x &&` guard.
//
// `forwardRef` because it is `Fade`'s child: Fade hands it a ref and reads
// `scrollTop` off that node on enter, so a component that drops the ref throws
// the moment the first character is typed. Only the ref: Fade's injected
// `style` (opacity/visibility) is still dropped, so the list stays visible.
const RequirementsList = React.forwardRef<
  HTMLDivElement,
  {
    copy: PasswordStrengthCopy;
    requirements: PasswordRequirements;
    checks: RequirementChecks;
    animated: boolean;
  }
>(({ copy, requirements, checks, animated }, ref) => (
  <Stack ref={ref} spacing={1}>
    <Typography variant="caption" color="text.secondary" fontWeight="medium">
      {copy.requirementsHeading}
    </Typography>
    {requirementRows(requirements, copy.requirements).map(({ check, label }) => (
      <RequirementItem key={check} met={checks[check]} animated={animated}>
        <RequirementIcon met={checks[check]} />
        <Typography variant="caption">{label}</Typography>
      </RequirementItem>
    ))}
  </Stack>
));
RequirementsList.displayName = 'RequirementsList';

// The visible sections. Kept apart from PasswordStrength itself so the exported
// component is just prop defaults plus the three memos, and every display guard
// lives in one place.
const PasswordStrengthBody: React.FC<{
  value: string;
  strength: number;
  copy: PasswordStrengthCopy;
  requirements: PasswordRequirements;
  requirementChecks: RequirementChecks;
  suggestions: string[];
  showStrengthLabel: boolean;
  showRequirements: boolean;
  showSuggestions: boolean;
  variant: PasswordStrengthProps['variant'];
  animated: boolean;
}> = ({
  copy,
  value,
  strength,
  requirements,
  requirementChecks,
  suggestions,
  showStrengthLabel,
  showRequirements,
  showSuggestions,
  variant,
  animated }) => (
    <Stack spacing={2}>
      {showStrengthLabel && (
        <StrengthHeading
          copy={copy}
          strength={strength}
          hasValue={value.length > 0}
          animated={animated}
        />
      )}

      <StrengthIndicator variant={variant} strength={strength} animated={animated} />

      {showRequirements && (
        <Fade in={value.length > 0}>
          <RequirementsList
            copy={copy}
            requirements={requirements}
            checks={requirementChecks}
            animated={animated}
          />
        </Fade>
      )}

      {showSuggestions && suggestions.length > 0 && value.length > 0 && (
        <Fade in={true}>
          <SuggestionsList suggestions={suggestions} heading={copy.suggestionsHeading} />
        </Fade>
      )}
    </Stack>
);

// Main component
export const PasswordStrength: FC<PasswordStrengthProps> = ({
  copy,
  value = '',
  showRequirements = true,
  requirements = defaultRequirements,
  showStrengthLabel = true,
  showSuggestions = false,
  variant = 'linear',
  animated = true,
  'data-testid': dataTestId }) => {
  const theme = useTheme();

  const strength = useMemo(
    () => calculatePasswordStrength(value, requirements),
    [value, requirements],
  );

  const requirementChecks = useMemo(
    () => evaluateRequirements(value, requirements),
    [value, requirements],
  );

  const suggestions = useMemo(
    () => buildSuggestions(requirementChecks, copy.suggestions, requirements.minLength ?? 0),
    [requirementChecks, copy.suggestions, requirements.minLength],
  );

  return (
    <StrengthContainer animated={animated} data-testid={dataTestId}>
      <OnPageTheme paper={false} fill={containerGround(theme)}>
        <PasswordStrengthBody
          copy={copy}
          value={value}
          strength={strength}
          requirements={requirements}
          requirementChecks={requirementChecks}
          suggestions={suggestions}
          showStrengthLabel={showStrengthLabel}
          showRequirements={showRequirements}
          showSuggestions={showSuggestions}
          variant={variant}
          animated={animated}
        />
      </OnPageTheme>
    </StrengthContainer>
  );
};

// Export default
export default PasswordStrength;

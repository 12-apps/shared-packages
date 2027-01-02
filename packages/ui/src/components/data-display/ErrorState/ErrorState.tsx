import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import RefreshIcon from '@mui/icons-material/Refresh';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import Stack from '@mui/material/Stack/index.js';
import Typography from '@mui/material/Typography/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React from 'react';

import {
  ERROR_ICON_BOX,
  ERROR_ICON_BOX_OPACITY,
  ERROR_ICON_SIZE,
  errorDisc,
  ERROR_MESSAGE_LINE_HEIGHT,
  ERROR_MESSAGE_MAX_WIDTH,
  ERROR_STATE_GAP_UNITS,
  ERROR_STATE_MIN_HEIGHT,
  ERROR_STATE_PADDING_UNITS,
  ERROR_TEXT_GAP_UNITS,
  RETRY_MARGIN_TOP_UNITS,
  RETRY_MIN_HEIGHT,
  RETRY_MIN_WIDTH,
} from './ErrorState.metrics';
import type { ErrorStateIconFrame, ErrorStateProps, ErrorStateSeverity } from './ErrorState.types';
import { resolveTestId } from '../../../platform/test-id';
import { outlinedActionStyles } from '../../form/Button/Button.styles';
import { rem, sxRem } from '../../../tokens/relative';
import { EN_US_ERROR_STATE_LABELS } from '../../../copy/en-US.error-state';
import { mutedHere, wordHere } from '../../../tokens/words-on-fill';

const makeTestId =
  (dataTestId?: string) =>
  (suffix: string): string =>
    dataTestId ? `${dataTestId}-${suffix}` : `error-state-${suffix}`;

const paletteFor = (theme: Theme, severity: ErrorStateSeverity) =>
  severity === 'error' ? theme.palette.error : theme.palette.warning;

const ErrorIcon: React.FC<{
  severity: ErrorStateSeverity;
  icon?: React.ReactNode;
  iconFrame: ErrorStateIconFrame;
  testId: string;
}> = ({ severity, icon, iconFrame, testId }) => {
  const theme = useTheme();
  const disc = errorDisc(theme, paletteFor(theme, severity), theme.palette.text.primary);
  if (iconFrame === 'none' && icon) {
    return (
      <Box data-testid={testId} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {icon}
      </Box>
    );
  }
  const Fallback = severity === 'error' ? ErrorOutlineIcon : WarningAmberIcon;

  return (
    <Box
      data-testid={testId}
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: rem(theme, ERROR_ICON_BOX),
        height: rem(theme, ERROR_ICON_BOX),
        borderRadius: '50%',
        backgroundColor: disc.ground,
        opacity: ERROR_ICON_BOX_OPACITY,
      }}
    >
      {icon ? (
        <Box component="span" sx={{ display: 'contents', color: disc.inherited }}>
          {icon}
        </Box>
      ) : (
        <Fallback sx={{ fontSize: sxRem(ERROR_ICON_SIZE), color: disc.glyph }} />
      )}
    </Box>
  );
};

const ErrorText: React.FC<{
  title?: string;
  message: string;
  titleId: string;
  testId: (suffix: string) => string;
}> = ({ title, message, titleId, testId }) => {
  const theme = useTheme();

  return (
    <Stack spacing={ERROR_TEXT_GAP_UNITS} alignItems="center">
      {title && (
        <Typography
          id={titleId}
          variant="h6"
          component="h3"
          data-testid={testId('title')}
          sx={{
            fontWeight: theme.typography.fontWeightMedium,
            color: wordHere(theme, 'primary'),
          }}
        >
          {title}
        </Typography>
      )}

      <Typography
        id={`${titleId}-message`}
        variant="body2"
        color={mutedHere(theme)}
        data-testid={testId('message')}
        sx={{
          maxWidth: rem(theme, ERROR_MESSAGE_MAX_WIDTH),
          lineHeight: ERROR_MESSAGE_LINE_HEIGHT,
        }}
      >
        {message}
      </Typography>
    </Stack>
  );
};

export const ErrorState: React.FC<ErrorStateProps> = React.memo((props) => {
  const {
    message,
    title,
    onRetry,
    retryLabel = EN_US_ERROR_STATE_LABELS.retry,
    retrying = false,
    severity = 'error',
    icon,
    iconFrame = 'disc',
    className,
  } = props;
  const theme = useTheme();
  const titleId = React.useId();
  // `dataTestId` is the documented spelling; `testID`, the shared contract's
  // other one, resolves to the same id.
  const dataTestId = resolveTestId(props);
  const testId = makeTestId(dataTestId);

  return (
    <Box
      role="alert"
      aria-labelledby={title ? titleId : undefined}
      aria-describedby={`${titleId}-message`}
      className={className}
      data-testid={dataTestId || 'error-state'}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        padding: theme.spacing(ERROR_STATE_PADDING_UNITS),
        minHeight: rem(theme, ERROR_STATE_MIN_HEIGHT),
        gap: theme.spacing(ERROR_STATE_GAP_UNITS),
      }}
    >
      <ErrorIcon severity={severity} icon={icon} iconFrame={iconFrame} testId={testId('icon')} />

      <ErrorText title={title} message={message} titleId={titleId} testId={testId} />

      {onRetry && (
        <Button
          variant="outlined"
          color={severity}
          disableFocusRipple
          onClick={onRetry}
          loading={retrying}
          loadingPosition="start"
          startIcon={<RefreshIcon />}
          data-testid={testId('retry-button')}
          sx={{
            ...outlinedActionStyles(theme, paletteFor(theme, severity)),
            mt: theme.spacing(RETRY_MARGIN_TOP_UNITS),
            minWidth: rem(theme, RETRY_MIN_WIDTH),
            minHeight: rem(theme, RETRY_MIN_HEIGHT),
          }}
        >
          {retryLabel}
        </Button>
      )}
    </Box>
  );
});

ErrorState.displayName = 'ErrorState';

export default ErrorState;

import SuccessIcon from '@mui/icons-material/CheckCircle';
import CloseIcon from '@mui/icons-material/Close';
import ErrorIcon from '@mui/icons-material/Error';
import InfoIcon from '@mui/icons-material/Info';
import WarningIcon from '@mui/icons-material/Warning';
import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import CircularProgress from '@mui/material/CircularProgress/index.js';
import Collapse from '@mui/material/Collapse/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import Typography from '@mui/material/Typography/index.js';
import { alpha, useTheme } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import React from 'react';

import { shadowInk } from '../../../tokens/ink';
import { rem, rems, sxRem } from '../../../tokens/relative';
import { TOAST_HOST } from '../toast-host/toast-host.metrics';

import { sonnerAnnouncement } from './Sonner.core';
import { SONNER, SONNER_ACTIONS, SONNER_GLASS, SONNER_MINIMAL, SONNER_TEXT } from './Sonner.metrics';
import type { SonnerItem, SonnerProps } from './Sonner.types';
import { OnPageTheme } from '../../../provider/PageTheme';

const renderToastIcon = (theme: Theme, icon: SonnerProps['icon'], type: SonnerProps['type']) => {
  if (icon) return icon;

  switch (type) {
    case 'success':
      return <SuccessIcon sx={{ fontSize: sxRem(SONNER.icon), color: 'success.main' }} />;
    case 'error':
      return <ErrorIcon sx={{ fontSize: sxRem(SONNER.icon), color: 'error.main' }} />;
    case 'warning':
      return <WarningIcon sx={{ fontSize: sxRem(SONNER.icon), color: 'warning.main' }} />;
    case 'info':
      return <InfoIcon sx={{ fontSize: sxRem(SONNER.icon), color: 'info.main' }} />;
    case 'loading':
      return <CircularProgress size={rem(theme, SONNER.spinner)} />;
    default:
      return null;
  }
};

const buildToastStyles = (
  theme: Theme,
  variant: SonnerProps['variant'],
  visible: boolean,
): CSSObject => {
  const { shadow } = SONNER_GLASS;
  const baseStyles: CSSObject = {
    borderRadius: theme.spacing(SONNER.radiusUnits),
    border: `1px solid ${theme.palette.divider}`,
    backgroundColor: theme.palette.background.paper,
    boxShadow: theme.shadows[4],
    transition: theme.transitions.create(['all', 'transform', 'opacity'], {
      duration: theme.transitions.duration.short,
    }),
    transform: visible ? 'scale(1)' : 'scale(0.95)',
    opacity: visible ? 1 : 0,
  };

  switch (variant) {
    case 'glass':
      return {
        ...baseStyles,
        backgroundColor: alpha(theme.palette.background.paper, SONNER_GLASS.paperAlpha),
        backdropFilter: `blur(${rem(theme, SONNER_GLASS.blur)})`,
        border: `1px solid ${alpha(theme.palette.primary.main, SONNER_GLASS.borderAlpha)}`,
        boxShadow: `${rems(theme, 0, shadow.offsetY, shadow.blur)} ${shadowInk(theme, shadow.alpha)}`,
      };

    case 'minimal':
      return {
        ...baseStyles,
        backgroundColor: theme.palette.background.default,
        border: 'none',
        boxShadow: 'none',
        borderLeft: `${rem(theme, SONNER_MINIMAL.barWidth)} solid ${theme.palette.primary.main}`,
        borderRadius: 0,
      };

    default:
      return baseStyles;
  }
};

// Title, description and the optional action row. Split out so the toast shell
// keeps only its own concerns — announcement, styling and dismissal.
const ToastContent: React.FC<{
  title?: SonnerProps['title'];
  description?: SonnerProps['description'];
  important: boolean;
  action?: SonnerProps['action'];
  cancel?: SonnerProps['cancel'];
}> = ({ title, description, important, action, cancel }) => (
  <Box sx={{ flex: 1, minWidth: 0 }}>
    {title && (
      <Typography
        variant="body2"
        sx={{
          fontWeight: important ? SONNER_TEXT.importantWeight : SONNER_TEXT.titleWeight,
          color: 'text.primary',
          mb: description ? SONNER_TEXT.titleGapUnits : 0,
        }}
      >
        {title}
      </Typography>
    )}

    {description && (
      <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: sxRem(SONNER_TEXT.descriptionSize) }}>
        {description}
      </Typography>
    )}

    {(action || cancel) && (
      <Box sx={{ display: 'flex', gap: SONNER_ACTIONS.gapUnits, mt: SONNER_ACTIONS.marginTopUnits }}>
        {action && (
          <ToastActionButton action={action} buttonVariant="contained" />
        )}
        {cancel && <ToastActionButton action={cancel} buttonVariant="outlined" />}
      </Box>
    )}
  </Box>
);

const ToastActionButton: React.FC<{
  action: NonNullable<SonnerProps['action']>;
  buttonVariant: 'contained' | 'outlined';
}> = ({ action, buttonVariant }) => (
  <Button
    size="small"
    onClick={action.onClick}
    variant={buttonVariant}
    sx={{
      fontSize: sxRem(SONNER_ACTIONS.fontSize),
      py: SONNER_ACTIONS.paddingVerticalUnits,
      px: SONNER_ACTIONS.paddingHorizontalUnits,
    }}
  >
    {action.label}
  </Button>
);

export const SonnerToast: React.FC<SonnerItem & { onDismiss: (id: string) => void }> = ({
  id,
  title,
  description,
  type = 'default',
  variant = 'default',
  closable = true,
  dismissLabel,
  action,
  cancel,
  icon,
  important = false,
  visible,
  onDismiss,
}) => {
  const theme = useTheme();
  const announcement = sonnerAnnouncement(important, type);

  const handleDismiss = () => {
    onDismiss(id);
  };

  return (
    <Collapse in={visible} timeout={200}>
      <Box
        role={announcement.role}
        aria-live={announcement.live}
        aria-atomic="true"
        sx={{
          ...buildToastStyles(theme, variant, visible),
          p: SONNER.paddingUnits,
          mb: 1,
          // 356–400 on desktop; on a phone, the viewport less the toaster's 16px
          // inset on each side, so the stack never starts off the left edge.
          minWidth: `min(${rem(theme, SONNER.minWidth)}, calc(100vw - ${rem(theme, 2 * TOAST_HOST.padding)}))`,
          maxWidth: `min(${rem(theme, SONNER.maxWidth)}, calc(100vw - ${rem(theme, 2 * TOAST_HOST.padding)}))`,
          display: 'flex',
          alignItems: 'flex-start',
          gap: SONNER.gapUnits,
        }}
      >
      <OnPageTheme>
          {renderToastIcon(theme, icon, type)}

          <ToastContent
            title={title}
            description={description}
            important={important}
            action={action}
            cancel={cancel}
          />

          {closable && (
            <IconButton
              size="small"
              onClick={handleDismiss}
              aria-label={dismissLabel}
              sx={{
                ml: 'auto',
                color: 'text.secondary',
                '&:hover': {
                  backgroundColor: 'action.hover',
                },
              }}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          )}
      </OnPageTheme>
      </Box>
    </Collapse>
  );
};

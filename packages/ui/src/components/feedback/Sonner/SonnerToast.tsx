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
import { useTheme } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import React from 'react';
import { asPage } from '../../../platform/as-page';

import { shadowInk } from '../../../tokens/ink';
import { labelOnNotice, type Notice, solidOnNotice, sonnerNotice } from '../../../tokens/notice';
import { rem, rems, sxRem } from '../../../tokens/relative';
import { plainButtonStates } from '../../form/Button/Button.styles';
import { TOAST_HOST } from '../toast-host/toast-host.metrics';

import { sonnerAnnouncement } from './Sonner.core';
import { SONNER, SONNER_ACTIONS, SONNER_GLASS, SONNER_MINIMAL, SONNER_TEXT } from './Sonner.metrics';
import type { SonnerItem, SonnerProps } from './Sonner.types';

/** The palette role a type's mark is drawn in: the brand's for the spinner, and where there is no mark. */
const roleOf = ({ palette }: Theme, type: NonNullable<SonnerProps['type']>) => {
  const { success, error, warning, info, primary } = palette;
  return { success, error, warning, info, loading: primary, default: primary }[type];
};

const renderToastIcon = (theme: Theme, icon: SonnerProps['icon'], type: SonnerProps['type'], { inks }: Notice) => {
  if (icon) return icon;
  const glyph = { fontSize: sxRem(SONNER.icon), color: inks.rest.mark };

  switch (type) {
    case 'success':
      return <SuccessIcon sx={glyph} />;
    case 'error':
      return <ErrorIcon sx={glyph} />;
    case 'warning':
      return <WarningIcon sx={glyph} />;
    case 'info':
      return <InfoIcon sx={glyph} />;
    case 'loading':
      return <CircularProgress color="inherit" size={rem(theme, SONNER.spinner)} sx={{ color: inks.rest.mark }} />;
    default:
      return null;
  }
};

const buildToastStyles = (
  theme: Theme,
  variant: SonnerProps['variant'],
  visible: boolean,
  { ground, edge }: Notice,
): CSSObject => {
  const { shadow } = SONNER_GLASS;
  const baseStyles: CSSObject = {
    borderRadius: theme.spacing(SONNER.radiusUnits),
    border: `1px solid ${edge}`,
    backgroundColor: ground,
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
        backdropFilter: `blur(${rem(theme, SONNER_GLASS.blur)})`,
        boxShadow: `${rems(theme, 0, shadow.offsetY, shadow.blur)} ${shadowInk(theme, shadow.alpha)}`,
      };

    case 'minimal':
      return {
        ...baseStyles,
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
  notice: Notice;
}> = ({ title, description, important, action, cancel, notice }) => (
  <Box sx={{ flex: 1, minWidth: 0 }}>
    {title && (
      <Typography
        variant="body2"
        sx={{
          fontWeight: important ? SONNER_TEXT.importantWeight : SONNER_TEXT.titleWeight,
          color: notice.inks.rest.word,
          mb: description ? SONNER_TEXT.titleGapUnits : 0,
        }}
      >
        {title}
      </Typography>
    )}

    {description && (
      <Typography variant="body2" sx={{ color: notice.inks.rest.quiet, fontSize: sxRem(SONNER_TEXT.descriptionSize) }}>
        {description}
      </Typography>
    )}

    {(action || cancel) && (
      <Box sx={{ display: 'flex', gap: SONNER_ACTIONS.gapUnits, mt: SONNER_ACTIONS.marginTopUnits }}>
        {action && (
          <ToastActionButton action={action} buttonVariant="contained" notice={notice} />
        )}
        {cancel && <ToastActionButton action={cancel} buttonVariant="outlined" notice={notice} />}
      </Box>
    )}
  </Box>
);

/** The brand's own pair, or its label and hairline held on the toast. */
const buttonPaint = (theme: Theme, buttonVariant: 'contained' | 'outlined', notice: Notice): CSSObject => {
  if (buttonVariant === 'contained') {
    const { fill, ink, hover } = solidOnNotice(theme, theme.palette.primary);
    return { backgroundColor: fill, color: ink, '&:hover': { backgroundColor: hover }, ...plainButtonStates(theme, 'solid', { backgroundColor: fill, color: ink }) };
  }
  const { ink, wash, border } = labelOnNotice(theme, theme.palette.primary.main, notice);
  return { color: ink, borderColor: border, '&:hover': { backgroundColor: wash }, ...plainButtonStates(theme, 'outline', { backgroundColor: 'transparent', color: ink }) };
};

const ToastActionButton: React.FC<{
  action: NonNullable<SonnerProps['action']>;
  buttonVariant: 'contained' | 'outlined';
  notice: Notice;
}> = ({ action, buttonVariant, notice }) => (
  <Button
    size="small"
    disableFocusRipple
    onClick={action.onClick}
    variant={buttonVariant}
    sx={(theme) => ({
      fontSize: rem(theme, SONNER_ACTIONS.fontSize),
      py: SONNER_ACTIONS.paddingVerticalUnits,
      px: SONNER_ACTIONS.paddingHorizontalUnits,
      ...buttonPaint(theme, buttonVariant, notice),
    })}
  >
    {action.label}
  </Button>
);

export const SonnerToast = asPage(function SonnerToast({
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
}: SonnerItem & { onDismiss: (id: string) => void }) {
  const theme = useTheme();
  const notice = sonnerNotice(theme, variant, roleOf(theme, type));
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
          ...buildToastStyles(theme, variant, visible, notice),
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
        {renderToastIcon(theme, icon, type, notice)}

        <ToastContent
          title={title}
          description={description}
          important={important}
          action={action}
          cancel={cancel}
          notice={notice}
        />

        {closable && (
          <IconButton
            size="small"
            onClick={handleDismiss}
            aria-label={dismissLabel}
            sx={{
              ml: 'auto',
              color: notice.inks.rest.close,
              '&:hover': {
                color: notice.inks.rest.control,
                backgroundColor: notice.controlWash,
              },
            }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        )}
      </Box>
    </Collapse>
  );
}, ({ variant }) => ({ veil: variant === 'glass' }));

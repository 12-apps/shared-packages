import SuccessIcon from '@mui/icons-material/CheckCircle';
import CloseIcon from '@mui/icons-material/Close';
import ErrorIcon from '@mui/icons-material/Error';
import InfoIcon from '@mui/icons-material/Info';
import WarningIcon from '@mui/icons-material/Warning';
import type { Theme } from '@mui/material/styles/index.js';
import Alert from '@mui/material/Alert/index.js';
import Box from '@mui/material/Box/index.js';
import Button from '@mui/material/Button/index.js';
import CircularProgress from '@mui/material/CircularProgress/index.js';
import IconButton from '@mui/material/IconButton/index.js';
import Portal from '@mui/material/Portal/index.js';
import Slide from '@mui/material/Slide/index.js';
import Typography from '@mui/material/Typography/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import React, { createContext, useCallback,useContext, useState } from 'react';

import { EN_US_COMMON_LABELS } from '../../../copy/en-US.common';
import { rem } from '../../../tokens/relative';

import { toastNotice, type Notice } from '../../../tokens/notice';

import type { PromiseToastOptions, ToastItem } from './Toast.base';
import { TOAST_MAX, toastLifetime, toastSeverity, toToastItem, trackPromiseWithToasts } from './Toast.core';
import { TOAST, TOAST_GLASS } from './Toast.metrics';
import type { ToastContainerProps, ToastContextType, ToastProps } from './Toast.types';
import { plainButtonStates } from '../../form/Button/Button.styles';
import { TOAST_HOST } from '../toast-host/toast-host.metrics';
import { outlastsTimer } from '../toast-host/toast-lifetime';

const ToastContext = createContext<ToastContextType | null>(null);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const addToast = useCallback(
    (toast: Omit<ToastProps, 'id'>): string => {
      const newToast = toToastItem(toast);
      const { id } = newToast;

      setToasts((prev) => [...prev, newToast]);

      const lifetime = toastLifetime(toast);
      if (lifetime !== null) {
        window.setTimeout(() => {
          removeToast(id);
        }, lifetime);
      }

      return id;
    },
    [removeToast],
  );

  const clearAllToasts = useCallback(() => {
    setToasts([]);
  }, []);

  const promise = useCallback(
    <T,>(promiseToResolve: Promise<T>, options: PromiseToastOptions<T>): Promise<T> =>
      trackPromiseWithToasts(promiseToResolve, options, addToast, removeToast),
    [addToast, removeToast],
  );

  const contextValue: ToastContextType = {
    toasts,
    addToast,
    removeToast,
    clearAllToasts,
    promise,
  };

  return <ToastContext.Provider value={contextValue}>{children}</ToastContext.Provider>;
};

export const useToast = (): ToastContextType => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
};

const renderVariantIcon = (theme: Theme, variant: ToastProps['variant'], notice: Notice) => {
  switch (variant) {
    case 'success':
      return <SuccessIcon />;
    case 'error':
      return <ErrorIcon />;
    case 'warning':
      return <WarningIcon />;
    case 'info':
      return <InfoIcon />;
    case 'promise':
      return <CircularProgress color="inherit" size={rem(theme, TOAST.spinner)} sx={{ color: notice.inks.rest.mark }} />;
    default:
      return null;
  }
};

const buildToastStyles = (theme: Theme, glass: boolean, { ground, edge, inks, controlWash }: Notice) => {
  const baseStyles = {
    backgroundColor: ground,
    color: inks.rest.word,
    // MUI fades the slot to 0.9. The fade is in the mark's own colour, where the theme's number is asked of it.
    '& > .MuiAlert-icon': { color: inks.rest.mark, opacity: 1 },
    // The two controls: the words' ink, held under its own wash too.
    '& .MuiButtonBase-root': { color: inks.rest.control, '&:hover': { backgroundColor: controlWash } },
    borderRadius: theme.spacing(TOAST.radiusUnits),
    transition: theme.transitions.create(['background-color', 'backdrop-filter'], {
      duration: theme.transitions.duration.standard,
    }),
  };

  if (glass) {
    return {
      ...baseStyles,
      backdropFilter: `blur(${rem(theme, TOAST_GLASS.blur)})`,
      border: `1px solid ${edge}`,
    };
  }

  return baseStyles;
};

/** Its colours: a spinner draws the brand's colour, any other mark its severity's. */
const noticeOf = (theme: Theme, variant: NonNullable<ToastProps['variant']>, glass: boolean): Notice =>
  toastNotice(theme, theme.palette[toastSeverity(variant)], glass && 'blurred', variant === 'promise' ? theme.palette.primary.main : undefined);

export const Toast: React.FC<ToastProps> = ({
  id = '',
  message,
  variant = 'default',
  closable = true,
  closeLabel = EN_US_COMMON_LABELS.close,
  action,
  glass = false,
  onClose,
  dataTestId = 'toast',
}) => {
  const theme = useTheme();
  const notice = noticeOf(theme, variant, glass);

  const handleClose = () => {
    if (onClose && id) {
      onClose(id);
    }
  };

  return (
    <Alert
      data-testid={dataTestId}
      icon={renderVariantIcon(theme, variant, notice)}
      severity={toastSeverity(variant)}
      onClose={closable ? handleClose : undefined}
      action={
        <Box sx={{ display: 'flex', alignItems: 'center', gap: TOAST.actionGapUnits }}>
          {action && (
            <Button
              data-testid={`${dataTestId}-action`}
              color="inherit"
              size="small"
              disableFocusRipple
              onClick={action.onClick}
              sx={plainButtonStates(theme, 'outline', { backgroundColor: 'transparent', color: 'inherit' })}
            >
              {action.label}
            </Button>
          )}
          {closable && (
            <IconButton
              data-testid={`${dataTestId}-close`}
              aria-label={closeLabel}
              color="inherit"
              size="small"
              onClick={handleClose}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          )}
        </Box>
      }
      sx={buildToastStyles(theme, glass, notice)}
    >
      <Typography data-testid={`${dataTestId}-message`} variant="body2">{message}</Typography>
    </Alert>
  );
};

export const ToastContainer: React.FC<ToastContainerProps> = ({
  closeLabel,
  position = 'top-right',
  maxToasts = TOAST_MAX,
  gap,
  className,
  dataTestId = 'toast-container',
}) => {
  const theme = useTheme();
  const context = useContext(ToastContext);
  
  if (!context) {
    throw new Error('ToastContainer must be used within a ToastProvider');
  }

  const { toasts, removeToast } = context;

  const getPositionStyles = (): React.CSSProperties => {
    const baseStyles: React.CSSProperties = {
      position: 'fixed',
      zIndex: TOAST_HOST.zIndex,
      display: 'flex',
      flexDirection: 'column',
      // `gap` is design px (default 8), read through the type scale.
      gap: rem(theme, gap ?? TOAST_HOST.gap),
      padding: rem(theme, TOAST_HOST.padding),
      pointerEvents: 'none',
    };

    switch (position) {
      case 'top-left':
        return { ...baseStyles, top: 0, left: 0 };
      case 'top-center':
        return { ...baseStyles, top: 0, left: '50%', transform: 'translateX(-50%)' };
      case 'top-right':
        return { ...baseStyles, top: 0, right: 0 };
      case 'bottom-left':
        return { ...baseStyles, bottom: 0, left: 0, flexDirection: 'column-reverse' };
      case 'bottom-center':
        return {
          ...baseStyles,
          bottom: 0,
          left: '50%',
          transform: 'translateX(-50%)',
          flexDirection: 'column-reverse',
        };
      case 'bottom-right':
        return { ...baseStyles, bottom: 0, right: 0, flexDirection: 'column-reverse' };
      default:
        return { ...baseStyles, top: 0, right: 0 };
    }
  };

  return (
    <Portal>
      <Box data-testid={dataTestId} className={className} sx={getPositionStyles()}>
        {toasts.slice(0, maxToasts).map((toast, index) => (
          <Slide
            key={toast.id}
            direction={position.includes('left') ? 'right' : 'left'}
            in={true}
            timeout={TOAST_HOST.slideMs}
            style={{ pointerEvents: 'auto' }}
          >
            <Box data-testid={`${dataTestId}-item-${index}`}>
              {/* With no end to its time it always has a way out (ADR 0128). */}
              <Toast
                closeLabel={closeLabel}
                {...toast}
                closable={outlastsTimer(toast.duration) || toast.closable}
                onClose={removeToast}
                dataTestId={toast.dataTestId || `toast-${index}`}
              />
            </Box>
          </Slide>
        ))}
      </Box>
    </Portal>
  );
};

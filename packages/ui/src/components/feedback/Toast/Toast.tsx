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
import { alpha, useTheme } from '@mui/material/styles/index.js';
import React, { createContext, useCallback,useContext, useState } from 'react';

import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { OnPageTheme } from '../../../provider/PageTheme';
import { tintStep } from '../../../tokens/declared-role';
import { rem } from '../../../tokens/relative';
import { wordsOnWash } from '../../data-display/Alert/own-ground';

import type { PromiseToastOptions, ToastItem } from './Toast.base';
import { TOAST_MAX, toastLifetime, toastSeverity, toToastItem, trackPromiseWithToasts } from './Toast.core';
import { TOAST, TOAST_ALERT, TOAST_GLASS } from './Toast.metrics';
import type { ToastContainerProps, ToastContextType, ToastProps } from './Toast.types';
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

const renderVariantIcon = (theme: Theme, variant: ToastProps['variant']) => {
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
      return <CircularProgress size={rem(theme, TOAST.spinner)} />;
    default:
      return null;
  }
};

const glassFill = (theme: Theme): string => alpha(theme.palette.background.paper, TOAST_GLASS.paperAlpha);

const buildToastStyles = (theme: Theme, variant: NonNullable<ToastProps['variant']>, glass: boolean) => {
  const baseStyles = {
    borderRadius: theme.spacing(TOAST.radiusUnits),
    transition: theme.transitions.create(['background-color', 'backdrop-filter'], {
      duration: theme.transitions.duration.standard,
    }),
  };

  if (glass) {
    return {
      ...baseStyles,
      backgroundColor: glassFill(theme),
      // MUI mixes its words for the opaque tint; the glass shows what is behind it.
      color: wordsOnWash(theme, tintStep(theme.palette[toastSeverity(variant)], 'light'), TOAST_ALERT.inkShift),
      backdropFilter: `blur(${rem(theme, TOAST_GLASS.blur)})`,
      border: `1px solid ${alpha(theme.palette.primary.main, TOAST_GLASS.borderAlpha)}`,
    };
  }

  return baseStyles;
};

/** MUI's `Alert` and its `Paper` are drawn on the page again; the glass keeps the `theme` around it. */
const drawnOn = (theme: Theme, glass: boolean) => (glass ? ({ component: 'div', theme } as const) : {});

const ToastOnGround: React.FC<ToastProps> = ({
  id = '',
  message,
  variant = 'default',
  closable = true,
  closeLabel = EN_US_UI_LABELS.common.close,
  action,
  glass = false,
  onClose,
  dataTestId = 'toast',
}) => {
  const theme = useTheme();

  const handleClose = () => {
    if (onClose && id) {
      onClose(id);
    }
  };

  return (
    <Alert
      {...drawnOn(theme, glass)}
      data-testid={dataTestId}
      icon={renderVariantIcon(theme, variant)}
      severity={toastSeverity(variant)}
      onClose={closable ? handleClose : undefined}
      action={
        <Box sx={{ display: 'flex', alignItems: 'center', gap: TOAST.actionGapUnits }}>
          {action && (
            <Button
              data-testid={`${dataTestId}-action`}
              color="inherit"
              size="small"
              onClick={action.onClick}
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
      sx={buildToastStyles(theme, variant, glass)}
    >
      <Typography data-testid={`${dataTestId}-message`} variant="body2">{message}</Typography>
    </Alert>
  );
};

/** The toast paints a ground of its own: an opaque tint, or the see-through glass. What it holds is drawn on that. */
export const Toast: React.FC<ToastProps> = (props) => {
  const theme = useTheme();
  return (
    <OnPageTheme paper={!props.glass} fill={props.glass ? glassFill(theme) : null}>
      <ToastOnGround {...props} />
    </OnPageTheme>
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

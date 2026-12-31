import { EN_US_SONNER_LABELS } from '../../../copy/en-US.sonner';
import Box from '@mui/material/Box/index.js';
import Portal from '@mui/material/Portal/index.js';
import React, { createContext, useCallback, useContext, useRef,useState, useMemo } from 'react';

import { rem, sxRem } from '../../../tokens/relative';
import { TOAST_HOST } from '../toast-host/toast-host.metrics';
import { outlastsTimer } from '../toast-host/toast-lifetime';

import type { SonnerPromiseOptions } from './Sonner.base';
import {
  sonnerLifetime,
  sonnerShortcuts,
  toSonnerItem,
  trackPromiseWithToasts,
  visibleSonners,
} from './Sonner.core';
import { createSonnerInstance } from './Sonner.instance';
import { SONNER_MORE } from './Sonner.metrics';
import { sonnerNotice } from '../../../tokens/notice';
import type { SonnerContextType, SonnerItem,SonnerProps } from './Sonner.types';
import { SonnerToast } from './SonnerToast';

const SonnerContext = createContext<SonnerContextType | null>(null);

const EXIT_TRANSITION_MS = 300;

const globalSonner = createSonnerInstance<Partial<SonnerProps>>();

// The toast instance for imperative API usage
export const toast: SonnerContextType = globalSonner.toast;

// Hook to register the global context (used internally by SonnerProvider)
export const useRegisterGlobalToast = globalSonner.useRegisterGlobalToast;

export const SonnerProvider: React.FC<{
  children: React.ReactNode;
  /**
   * The dismiss button's accessible name, for every toast this provider
   * raises. REQUIRED and mounted ONCE — the shortcut helpers
   * (`sonner.success(…)`) take a message and nothing else by design, so the
   * word cannot be a per-call argument without changing what they are for.
   */
  dismissLabel: string;
  /**
   * The "+N more" line when more toasts are queued than fit. Defaults to the
   * labels pack's `sonner.hiddenCount`.
   */
  hiddenCountLabel?: (hiddenCount: number) => string;
}> = ({ children, dismissLabel, hiddenCountLabel }) => {
  const [toasts, setToasts] = useState<SonnerItem[]>([]);
  const toastCounter = useRef(0);

  // Hide first, then drop after the exit transition. Passing no id targets every
  // toast; the two branches only differ in which toasts they match, so that is
  // the only thing that varies here.
  const dismiss = useCallback((id?: string) => {
    const matches = (toast: SonnerItem) => id === undefined || toast.id === id;

    setToasts((prev) =>
      prev.map((toast) => (matches(toast) ? { ...toast, visible: false } : toast)),
    );

    window.setTimeout(() => {
      setToasts((prev) => prev.filter((toast) => !matches(toast)));
    }, EXIT_TRANSITION_MS);
  }, []);

  const addToast = useCallback(
    (toast: Omit<SonnerProps, 'id'>, type?: SonnerProps['type']): string => {
      const id = `sonner-${++toastCounter.current}`;
      setToasts((prev) => [...prev, { ...toSonnerItem(toast, id, type), visible: true }]);
      const lifetime = sonnerLifetime(toast);
      if (lifetime !== null) window.setTimeout(() => dismiss(id), lifetime);
      return id;
    },
    [dismiss],
  );

  const shortcuts = useMemo(
    () => sonnerShortcuts<Partial<SonnerProps>>(dismissLabel, addToast),
    [addToast],
  );

  const promise = useCallback(
    <T,>(promiseToResolve: Promise<T>, options: SonnerPromiseOptions<T>): Promise<T> =>
      trackPromiseWithToasts(promiseToResolve, options, { ...shortcuts, dismiss }),
    [shortcuts, dismiss],
  );

  const contextValue: SonnerContextType = { ...shortcuts, dismiss, promise };

  // Register this context globally for imperative API
  useRegisterGlobalToast(contextValue);

  return (
    <SonnerContext.Provider value={contextValue}>
      {children}
      <SonnerToaster toasts={toasts} onDismiss={dismiss} hiddenCountLabel={hiddenCountLabel} />
    </SonnerContext.Provider>
  );
};

export const useSonner = (): SonnerContextType => {
  const context = useContext(SonnerContext);
  if (!context) {
    throw new Error('useSonner must be used within a SonnerProvider');
  }
  return context;
};

const SonnerToaster: React.FC<{
  toasts: SonnerItem[];
  onDismiss: (id: string) => void;
  hiddenCountLabel?: (hiddenCount: number) => string;
}> = ({ toasts, onDismiss, hiddenCountLabel = EN_US_SONNER_LABELS.hiddenCount }) => {
  // Limit visible toasts to prevent overflow
  const { visible, hiddenCount } = visibleSonners(toasts);

  return (
    <Portal>
      <Box
        sx={{
          position: 'fixed',
          top: sxRem(TOAST_HOST.padding),
          right: sxRem(TOAST_HOST.padding),
          zIndex: TOAST_HOST.zIndex,
          display: 'flex',
          flexDirection: 'column',
          pointerEvents: 'none',
          maxHeight: (theme) => `calc(100vh - ${rem(theme, 2 * TOAST_HOST.padding)})`,
          overflowY: 'auto',
          overflowX: 'hidden' }}
      >
        {hiddenCount > 0 && (
          <Box
            sx={{
              p: SONNER_MORE.paddingUnits,
              mb: SONNER_MORE.marginBottomUnits,
              textAlign: 'center',
              fontSize: sxRem(SONNER_MORE.fontSize),
              color: (theme) => sonnerNotice(theme, 'minimal', theme.palette.primary).inks.rest.quiet,
              pointerEvents: 'none' }}
          >
            {hiddenCountLabel(hiddenCount)}
          </Box>
        )}
        {visible.map((toast) => (
          <Box key={toast.id} sx={{ pointerEvents: 'auto' }}>
            {/* With no end to its time it always has a way out (ADR 0128). */}
            <SonnerToast
              {...toast}
              closable={outlastsTimer(toast.duration) || toast.closable}
              onDismiss={onDismiss}
            />
          </Box>
        ))}
      </Box>
    </Portal>
  );
};

// Export Toaster as alias for SonnerProvider for stories compatibility
export const Toaster: React.FC<{
  children?: React.ReactNode;
  position?: string;
  theme?: string;
  expand?: boolean;
  richColors?: boolean;
  closeButton?: boolean;
  dismissLabel: string;
  hiddenCountLabel?: (hiddenCount: number) => string;
}> = ({ children, dismissLabel, hiddenCountLabel }) => (
  <SonnerProvider dismissLabel={dismissLabel} hiddenCountLabel={hiddenCountLabel}>
    {children}
  </SonnerProvider>
);

import * as React from 'react';

import type { PromiseToastOptions, ToastBaseProps, ToastContextType, ToastItem } from './Toast.base';
import { toastLifetime, toToastItem, trackPromiseWithToasts } from './Toast.core';
import { useToastClocks } from '../toast-host/toast-clocks';
import { seenThrough, type InlineLevel } from '../../../platform/inline-level';

export const ToastContext = React.createContext<ToastContextType | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);

  const removeToast = React.useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const addToast = React.useCallback((toast: Omit<ToastBaseProps, 'id'>): string => {
    const item = toToastItem(toast);
    setToasts((prev) => [...prev, item]);
    return item.id;
  }, []);

  const clearAllToasts = React.useCallback(() => setToasts([]), []);

  const promise = React.useCallback(
    <T,>(promiseToResolve: Promise<T>, options: PromiseToastOptions<T>): Promise<T> =>
      trackPromiseWithToasts(promiseToResolve, options, addToast, removeToast),
    [addToast, removeToast],
  );

  useToastClocks(toasts, toastLifetime, removeToast);

  const value = React.useMemo(
    () => ({ toasts, addToast, removeToast, clearAllToasts, promise }),
    [toasts, addToast, removeToast, clearAllToasts, promise],
  );

  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
}

(ToastProvider as InlineLevel).inlineLevel = seenThrough;

export function useToast(): ToastContextType {
  const context = React.useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}

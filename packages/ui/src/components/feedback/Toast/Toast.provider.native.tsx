import * as React from 'react';

import type { PromiseToastOptions, ToastBaseProps, ToastContextType, ToastItem } from './Toast.base';
import { toastLifetime, toToastItem, trackPromiseWithToasts } from './Toast.core';
import { seenThrough, type InlineLevel } from '../../../platform/inline-level';

export const ToastContext = React.createContext<ToastContextType | null>(null);

type Timers = Map<string, ReturnType<typeof setTimeout>>;

function clearTimers(timers: Timers): void {
  timers.forEach((timer) => clearTimeout(timer));
  timers.clear();
}

/**
 * One clock per raised toast that has a lifetime, following the list itself: a
 * toast that leaves takes its clock with it, and a provider that unmounts (its
 * screen was popped) leaves none running.
 */
function useToastClocks(toasts: ToastItem[], removeToast: (id: string) => void): void {
  const [timers] = React.useState<Timers>(() => new Map());

  React.useEffect(() => {
    const raised = new Set(toasts.map((toast) => toast.id));
    timers.forEach((timer, id) => {
      if (raised.has(id)) return;
      clearTimeout(timer);
      timers.delete(id);
    });
    toasts.forEach((toast) => {
      const lifetime = toastLifetime(toast);
      if (lifetime === null || timers.has(toast.id)) return;
      timers.set(toast.id, setTimeout(() => removeToast(toast.id), lifetime));
    });
  }, [toasts, removeToast, timers]);

  React.useEffect(() => () => clearTimers(timers), [timers]);
}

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

  useToastClocks(toasts, removeToast);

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

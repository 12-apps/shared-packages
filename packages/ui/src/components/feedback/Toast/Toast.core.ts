import type { PromiseToastOptions, ToastBaseProps, ToastItem, ToastVariant } from './Toast.base';
import { lifetimeOr } from '../toast-host/toast-lifetime';

/** What a raised toast does, whichever renderer draws it. */

/** How long a toast that names no `duration` stays, in ms. */
export const TOAST_DURATION_MS = 5000;

/** How many toasts a container shows at once unless it says otherwise. */
export const TOAST_MAX = 5;

/** How long the toast stays, in ms; `null` for one that stays until it is dismissed. */
export const toastLifetime = (toast: Pick<ToastBaseProps, 'persistent' | 'duration'>): number | null =>
  lifetimeOr(toast, TOAST_DURATION_MS);

/** The toast as the provider keeps it: named, and stamped with when it was raised. */
export const toToastItem = (toast: Omit<ToastBaseProps, 'id'>): ToastItem => ({
  ...toast,
  id: `toast-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
  timestamp: Date.now(),
});

/** 'default' and 'promise' have no severity of their own; both read as info. */
export const toastSeverity = (variant: ToastVariant): Exclude<ToastVariant, 'default' | 'promise'> =>
  variant === 'default' || variant === 'promise' ? 'info' : variant;

// success/error may be a literal or a formatter over the settled value.
const resolveToastMessage = <T,>(message: string | ((value: T) => string), value: T): string =>
  typeof message === 'function' ? message(value) : message;

/**
 * Shows a persistent "loading" toast for the life of a promise, then swaps it
 * for a success or error one. It takes add/remove rather than reaching for
 * context, so each renderer's provider passes its own.
 */
export const trackPromiseWithToasts = async <T,>(
  promiseToResolve: Promise<T>,
  options: PromiseToastOptions<T>,
  addToast: (toast: Omit<ToastBaseProps, 'id'>) => string,
  removeToast: (id: string) => void,
): Promise<T> => {
  const toastId = addToast({
    message: options.loading,
    variant: 'promise',
    persistent: true,
  });

  try {
    const data = await promiseToResolve;

    removeToast(toastId);
    addToast({ message: resolveToastMessage(options.success, data), variant: 'success' });

    return data;
  } catch (error) {
    removeToast(toastId);
    addToast({ message: resolveToastMessage(options.error, error), variant: 'error' });

    throw error;
  }
};

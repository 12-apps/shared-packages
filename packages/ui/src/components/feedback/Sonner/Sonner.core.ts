import type { ReactNode } from 'react';

import type {
  SonnerBaseProps,
  SonnerPromiseOptions,
  SonnerRaised,
  SonnerShortcuts,
  SonnerType,
} from './Sonner.base';
import { lifetimeOr } from '../toast-host/toast-lifetime';

/** What a raised toast does, whichever renderer draws it. */

/** How long a toast that names no `duration` stays, in ms. */
const SONNER_DURATION_MS = 4000;

/** How many toasts are drawn at once; the older ones are counted above them. */
const SONNER_MAX_VISIBLE = 5;

/** How long the toast stays, in ms; `null` for one that stays until it is dismissed. */
export const sonnerLifetime = (toast: Pick<SonnerBaseProps, 'persistent' | 'duration'>): number | null =>
  lifetimeOr(toast, SONNER_DURATION_MS);

/** The toast as a provider keeps it: named, typed, and stamped with when it was raised. */
export const toSonnerItem = <Props extends SonnerBaseProps>(
  toast: Props,
  id: string,
  type?: SonnerType,
): Props & SonnerRaised => ({
  ...toast,
  id,
  type: type || toast.type || 'default',
  createdAt: Date.now(),
});

/** The newest toasts, oldest first, and how many older ones wait above them. */
export const visibleSonners = <Item>(toasts: Item[]): { visible: Item[]; hiddenCount: number } => ({
  visible: toasts.slice(-SONNER_MAX_VISIBLE),
  hiddenCount: Math.max(0, toasts.length - SONNER_MAX_VISIBLE),
});

/**
 * Errors and toasts flagged important interrupt the screen reader; the rest wait
 * for the next pause. Computed once instead of duplicating the same condition
 * across the role and aria-live attributes.
 */
export const sonnerAnnouncement = (
  important: boolean,
  type: SonnerBaseProps['type'],
): { role: 'alert' | 'status'; live: 'assertive' | 'polite' } =>
  important || type === 'error'
    ? { role: 'alert', live: 'assertive' }
    : { role: 'status', live: 'polite' };

/**
 * The shortcuts differ only by the type they tag and, for loading, by pinning
 * persistent. Built from one factory rather than six near-identical blocks.
 */
export const sonnerShortcuts = <Options extends Partial<SonnerBaseProps>>(
  dismissLabel: string,
  raise: (toast: SonnerBaseProps, type: SonnerType) => string,
): SonnerShortcuts<Options> => {
  const shortcut =
    (type: SonnerType, extra?: Partial<SonnerBaseProps>) =>
    (message: ReactNode, options?: Options): string =>
      raise({ dismissLabel, ...options, ...extra, title: message }, type);

  return {
    toast: shortcut('default'),
    success: shortcut('success'),
    error: shortcut('error'),
    warning: shortcut('warning'),
    info: shortcut('info'),
    loading: shortcut('loading', { persistent: true }),
  };
};

const resolveMessage = <T,>(message: ReactNode | ((value: T) => ReactNode), value: T): ReactNode =>
  typeof message === 'function' ? message(value) : message;

/**
 * Shows a pinned loading toast for the life of a promise, then swaps it for a
 * success or error one. Takes the shortcuts it needs rather than reaching for
 * context, so each renderer's provider passes its own.
 */
export const trackPromiseWithToasts = async <T,>(
  promiseToResolve: Promise<T>,
  options: SonnerPromiseOptions<T>,
  toasts: {
    loading: (message: ReactNode) => string;
    success: (message: ReactNode) => string;
    error: (message: ReactNode) => string;
    dismiss: (id?: string) => void;
  },
): Promise<T> => {
  const toastId = toasts.loading(options.loading);

  try {
    const data = await promiseToResolve;
    toasts.dismiss(toastId);
    toasts.success(resolveMessage(options.success, data));
    return data;
  } catch (err) {
    toasts.dismiss(toastId);
    toasts.error(resolveMessage(options.error, err instanceof Error ? err : new Error(String(err))));
    throw err;
  }
};

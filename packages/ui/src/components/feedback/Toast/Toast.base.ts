import type { ReactNode } from 'react';

import type { ToastPosition } from '../toast-host/toast-host.base';

/**
 * THE CONTRACT BOTH RENDERERS HONOUR. It imports neither MUI nor react-native,
 * because it is in both declaration outputs.
 */
export type { ToastPosition };

export type ToastVariant = 'default' | 'success' | 'error' | 'warning' | 'info' | 'promise';

export interface ToastBaseProps {
  id?: string;
  message: ReactNode;
  variant?: ToastVariant;
  duration?: number;
  persistent?: boolean;
  closable?: boolean;
  /** The close button's accessible name; defaults to `UI_LABELS['en-US'].common.close`;
   *  a host passes `CHROME_COPY[locale].dismissToast`. */
  closeLabel?: string;
  action?: {
    label: string;
    onClick: () => void;
  };
  promise?: {
    loading: string;
    success: string | ((data: unknown) => string);
    error: string | ((error: unknown) => string);
  };
  glass?: boolean;
  onClose?: (id: string) => void;
  dataTestId?: string;
}

export interface ToastContainerBaseProps {
  /** Applied to every toast that sets no `closeLabel` of its own. */
  closeLabel?: string;
  position?: ToastPosition;
  maxToasts?: number;
  gap?: number;
  dataTestId?: string;
}

export interface ToastItem extends ToastBaseProps {
  id: string;
  timestamp: number;
}

export interface PromiseToastOptions<T> {
  loading: string;
  success: string | ((data: T) => string);
  error: string | ((error: unknown) => string);
}

export interface ToastContextType {
  toasts: ToastItem[];
  addToast: (toast: Omit<ToastBaseProps, 'id'>) => string;
  removeToast: (id: string) => void;
  clearAllToasts: () => void;
  promise: <T>(promise: Promise<T>, options: PromiseToastOptions<T>) => Promise<T>;
}

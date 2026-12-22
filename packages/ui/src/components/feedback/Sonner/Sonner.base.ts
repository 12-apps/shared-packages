import type { ReactNode } from 'react';

export type SonnerVariant = 'default' | 'glass' | 'minimal';
export type SonnerType = 'default' | 'success' | 'error' | 'warning' | 'info' | 'loading';

/** A button inside the toast. */
export interface SonnerButton {
  label: string;
  onClick: () => void;
}

/** What a toast says and does, whichever renderer draws it. */
export interface SonnerBaseProps {
  /** The dismiss button's accessible name — it carries a glyph only. REQUIRED. */
  dismissLabel: string;
  title?: ReactNode;
  description?: ReactNode;
  type?: SonnerType;
  variant?: SonnerVariant;
  /** In ms; 4000 when left out, and 0 stays until dismissed. */
  duration?: number;
  /** Stays until dismissed, whatever `duration` says. */
  persistent?: boolean;
  closable?: boolean;
  action?: SonnerButton;
  cancel?: SonnerButton;
  icon?: ReactNode;
  /** Interrupts the screen reader, and sets the title in a heavier weight. */
  important?: boolean;
  onClose?: (id: string) => void;
  onDismiss?: (id: string) => void;
}

/** What a raised toast has that a caller does not give. */
export interface SonnerRaised {
  id: string;
  type: SonnerType;
  createdAt: number;
}

export interface SonnerPromiseOptions<T> {
  loading: ReactNode;
  success: ReactNode | ((data: T) => ReactNode);
  error: ReactNode | ((error: Error) => ReactNode);
}

/** One function per kind of toast. Each takes the title, and answers the toast's id. */
export type SonnerShortcuts<Options> = Record<
  'toast' | Exclude<SonnerType, 'default'>,
  (message: ReactNode, options?: Options) => string
>;

/** The api a provider hands out. `Options` is the renderer's own toast props. */
export interface SonnerContextBase<Options> extends SonnerShortcuts<Options> {
  /** With no id, every toast. */
  dismiss: (id?: string) => void;
  promise: <T>(promise: Promise<T>, options: SonnerPromiseOptions<T>) => Promise<T>;
}

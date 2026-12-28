import type * as React from 'react';

/**
 * THE CONTRACT BOTH RENDERERS HONOUR — and nothing else.
 *
 * Imports no MUI and no react-native, on purpose: it ships in both
 * declaration outputs. `onRetry` takes no event on either side, so it lives
 * here; the web adds `className`, the native side a `View`'s own props.
 */
export type ErrorStateSeverity = 'error' | 'warning';

/** `disc` (default) draws the icon in the tinted 80px disc; `none` draws it bare. */
export type ErrorStateIconFrame = 'disc' | 'none';

export interface ErrorStateBaseProps {
  /**
   * The error message to display
   */
  message: string;

  /**
   * Optional title for the error state
   */
  title?: string;

  /**
   * Callback function when retry button is clicked
   */
  onRetry?: () => void;

  /**
   * Custom label for the retry button
   * @default 'Retry'
   */
  retryLabel?: string;

  /**
   * The retry the button started is running: the button stays mounted, busy
   * and disabled, so a tap never takes it away before the answer comes.
   * @default false
   */
  retrying?: boolean;

  /**
   * Visual severity of the error
   * @default 'error'
   */
  severity?: ErrorStateSeverity;

  /**
   * Optional custom icon to display
   */
  icon?: React.ReactNode;

  /**
   * How the icon is framed. `disc` draws it inside the severity-tinted disc at
   * reduced opacity; `none` draws it bare and at full opacity, which is what a
   * mascot or illustration passed as `icon` needs.
   * @default 'disc'
   */
  iconFrame?: ErrorStateIconFrame;

  /**
   * Test ID for component testing
   */
  dataTestId?: string;

  testID?: string;
}

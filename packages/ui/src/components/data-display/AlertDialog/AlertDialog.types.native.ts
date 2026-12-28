import type { ReactNode } from 'react';

import type { AlertDialogBaseProps } from './AlertDialog.base';
import type { TestIdProps } from '../../../platform/test-id';

export type { AlertDialogButton, AlertDialogVariant } from './AlertDialog.base';

/**
 * The native `AlertDialog`: the shared contract over React Native's own `Modal`.
 *
 * MUI's `Dialog` props (`sx`, `container`, `maxWidth`, `slotProps`, …) are left
 * out, so a native caller cannot ask for what a device does not draw. See
 * NATIVE-NOTES.md.
 */
export interface AlertDialogProps extends AlertDialogBaseProps, TestIdProps {
  open: boolean;
  /**
   * The dialog asks to close: Android's Back, Escape and a press on the
   * backdrop alone, and the cancel button and the X after `onCancel`. Left out,
   * none of them closes it.
   */
  onClose?: () => void;
  /** Under the description, scrolling with it: a field, a picker, a list. */
  children?: ReactNode;
}

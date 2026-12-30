import type { ReactNode } from 'react';

/**
 * THE CONTRACT BOTH `AlertDialog` RENDERERS HONOUR, and the rules they share.
 *
 * No MUI and no react-native here: this file ships in both declaration
 * outputs, and a native consumer has no `@mui/material` to resolve a type
 * against. `onClose` is not here: the web's is MUI's and carries a reason.
 */
export type AlertDialogVariant = 'default' | 'destructive' | 'glass';
export type AlertDialogButton = 'confirm' | 'cancel';

export interface AlertDialogBaseProps {
  /**
   * The variant of the alert dialog
   */
  variant?: AlertDialogVariant;

  /**
   * Whether the dialog should have a glow effect
   */
  glow?: boolean;

  /**
   * Whether the dialog should have a pulse animation
   */
  pulse?: boolean;

  /**
   * Where the paper sits: in the middle, or at the foot, as wide as its place
   * with the top corners rounded. On the web a `container` given with `'foot'`
   * also holds the veil to that element.
   */
  placement?: 'center' | 'foot';

  /**
   * With `placement="foot"`, the widest the content gets (design px), centred
   * in a paper that is wider.
   */
  contentMaxWidth?: number;

  /**
   * Title of the dialog
   */
  title?: string;

  /**
   * Description text
   */
  description?: ReactNode;

  /**
   * Icon to display in the dialog
   */
  icon?: ReactNode;

  /**
   * Text for the cancel button
   */
  cancelText?: string;

  /**
   * Text for the confirm button
   */
  confirmText?: string;

  /**
   * The corner close button's accessible name. Defaults to `close`, as it
   * always read; a host passes `CHROME_COPY[locale].closePanel`.
   */
  closeLabel?: string;

  /**
   * Whether the corner X is drawn. Defaults to `true`. Pass `false` when
   * leaving without an answer is not one of the answers, or when the dialog's
   * own buttons already say everything the X would: the title then takes the
   * X's room, and Back, Escape and the backdrop still call `onClose`.
   */
  showCloseButton?: boolean;

  /**
   * Called by the cancel button and by the corner X, before `onClose`
   */
  onCancel?: () => void;

  /**
   * Callback when confirm is clicked
   */
  onConfirm?: () => void;

  /**
   * Whether to show the cancel button
   */
  showCancel?: boolean;

  /**
   * Whether the confirm action is loading
   */
  loading?: boolean;

  /**
   * Whether the confirm button is disabled
   */
  confirmDisabled?: boolean;

  /**
   * Which button owns focus when the dialog opens. Defaults to the emphasised
   * one — `confirm`, unless `emphasis="cancel"` — which is right for an
   * acknowledgement; a destructive dialog should pass `cancel` so a stray Enter
   * on the trigger cannot complete the action.
   */
  initialFocus?: AlertDialogButton;

  /**
   * Which button is the filled, primary one. Defaults to `confirm`. Pass
   * `cancel` when backing out is the action to steer toward — a "discard what
   * you wrote?" question, where the confirm is the loss: cancel is then filled
   * and takes the primary slot (right, or on top once the row stacks), and the
   * confirm steps down to the neutral outline cancel normally wears — primary
   * and neutral, whatever the variant. The two buttons then grow to share the
   * row, so once it stacks each takes its full width; focus opens on the cancel
   * unless `initialFocus` says otherwise. With `showCancel={false}` it has no
   * effect: the confirm keeps its default, filled look.
   */
  emphasis?: AlertDialogButton;

  /**
   * Optional data-testid attribute for testing
   */
  'data-testid'?: string;
}

/**
 * The emphasis that applies: `cancel` only while the cancel is shown. A hidden
 * cancel with the confirm stepped down would leave a dialog with no primary.
 */
export const effectiveEmphasis = (
  emphasis: AlertDialogBaseProps['emphasis'],
  showCancel: boolean,
): AlertDialogButton => (emphasis === 'cancel' && showCancel ? 'cancel' : 'confirm');

/**
 * Whether the cancel owns focus on open: what `initialFocus` says, and when it
 * says nothing, the emphasised button — so Enter on a steered question keeps
 * the work instead of completing the loss.
 */
export const focusesCancel = (
  initialFocus: AlertDialogBaseProps['initialFocus'],
  emphasis: AlertDialogButton,
): boolean => (initialFocus ?? emphasis) === 'cancel';

/** The two buttons in slot order: the emphasised one LAST, the primary slot. */
export const inSlotOrder = (
  emphasis: AlertDialogBaseProps['emphasis'],
  cancel: ReactNode,
  confirm: ReactNode,
): ReactNode[] => (emphasis === 'cancel' ? [confirm, cancel] : [cancel, confirm]);

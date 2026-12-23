import type { ModalProps, StyleProp, ViewProps, ViewStyle } from 'react-native';

import type {
  DialogActionsBaseProps,
  DialogBaseProps,
  DialogContentBaseProps,
  DialogHeaderBaseProps,
} from './Dialog.base';

export type {
  DialogActionsAlignment,
  DialogActionsBaseProps,
  DialogBaseProps,
  DialogBorderRadius,
  DialogContentBaseProps,
  DialogHeaderBaseProps,
  DialogSize,
  DialogVariant,
} from './Dialog.base';

/** Everything a native slot takes on top of its shared contract. */
type NativeSlotProps<Base> = Base & Omit<ViewProps, keyof Base | 'style'> & {
  style?: StyleProp<ViewStyle>;
};

/**
 * The native `Dialog`: the shared contract over React Native's own `Modal`.
 *
 * `Modal`'s props come through so a consumer can pick the presentation
 * (`animationType`, `statusBarTranslucent`, `supportedOrientations`). `visible`
 * is spoken for — `open` is the shared name — and `onRequestClose` is wired to
 * `onClose` unless the dialog is `persistent`, which is what makes the Android
 * back button and the browser's Escape key behave like the web's.
 *
 * `style` lands on the PAPER, the box the web styles through `PaperProps.sx`.
 */
export type DialogProps = DialogBaseProps &
  Omit<ModalProps, keyof DialogBaseProps | 'visible' | 'onRequestClose' | 'style'> & {
    style?: StyleProp<ViewStyle>;
    /**
     * Back and Escape alone, for a `persistent` dialog that still closes on
     * them while its backdrop does nothing — what the web gets by handling
     * Escape in `onKeyDown` over a persistent `Dialog`. Left out, Back and
     * Escape follow the backdrop: `onClose`, or nothing when persistent.
     */
    onRequestBack?: () => void;
  };

export type DialogHeaderProps = NativeSlotProps<DialogHeaderBaseProps>;

export type DialogContentProps = NativeSlotProps<DialogContentBaseProps> & {
  /**
   * The scrolled content's own box, in place of the body's padding: a body
   * that lays its children out itself (gaps, its own sides) sets it whole.
   */
  contentContainerStyle?: StyleProp<ViewStyle>;
};

export type DialogActionsProps = NativeSlotProps<DialogActionsBaseProps>;

import type { ModalProps as RNModalProps, StyleProp, ViewProps, ViewStyle } from 'react-native';

import type { ModalBaseProps, ModalContentBaseProps } from './Modal.base';

export type {
  ModalBaseProps,
  ModalBorderRadius,
  ModalContentBaseProps,
  ModalSize,
  ModalVariant,
} from './Modal.base';

/**
 * The native `Modal`: the shared contract over React Native's own `Modal`.
 *
 * `Modal`'s props come through so a consumer can pick the presentation
 * (`animationType`, `statusBarTranslucent`, `supportedOrientations`) and pass
 * the accessibility props the stories give the web (`role`, `aria-modal`,
 * `aria-labelledby`). `visible` is spoken for — `open` is the shared name — and
 * `onRequestClose` is wired to `onClose` unless the modal is `persistent`,
 * which is what makes Android's Back and the browser's Escape behave like the
 * web's Escape.
 *
 * `style` lands on the PANEL, the box the web draws with `panelSx`.
 */
export type ModalProps = ModalBaseProps &
  Omit<RNModalProps, keyof ModalBaseProps | 'visible' | 'onRequestClose' | 'style'> & {
    style?: StyleProp<ViewStyle>;
  };

export type ModalContentProps = ModalContentBaseProps &
  Omit<ViewProps, keyof ModalContentBaseProps | 'style'> & {
    style?: StyleProp<ViewStyle>;
  };

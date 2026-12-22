import type { StyleProp, ViewStyle } from 'react-native';

import type { ToastBaseProps, ToastContainerBaseProps } from './Toast.base';

export type { ToastContextType, ToastPosition, ToastVariant } from './Toast.base';

/** The native `Toast`: the shared contract, with React Native's own id and style for the box. */
export interface ToastProps extends ToastBaseProps {
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** The native `ToastContainer`: the shared contract. The web's `className` has no meaning on a device. */
export type ToastContainerProps = ToastContainerBaseProps;

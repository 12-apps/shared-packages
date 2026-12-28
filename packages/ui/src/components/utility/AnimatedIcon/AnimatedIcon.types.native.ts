import type { GestureResponderEvent, NativeSyntheticEvent, StyleProp, TargetedEvent, ViewStyle } from 'react-native';

import type { AnimatedIconBaseProps } from './AnimatedIcon.base';
import type { TestIdProps } from '../../../platform/test-id';

export type { AnimatedIconBaseProps, AnimationSize, AnimationVariant, ShadowStyle } from './AnimatedIcon.base';

/** The native `AnimatedIcon`: the shared contract, a press under either name, and focus. */
export interface AnimatedIconProps extends AnimatedIconBaseProps, TestIdProps {
  style?: StyleProp<ViewStyle>;
  onPress?: (event: GestureResponderEvent) => void;
  /** The web's name for `onPress`, which the shared stories pass. */
  onClick?: (event: GestureResponderEvent) => void;
  onFocus?: (event: NativeSyntheticEvent<TargetedEvent>) => void;
  onBlur?: (event: NativeSyntheticEvent<TargetedEvent>) => void;
}

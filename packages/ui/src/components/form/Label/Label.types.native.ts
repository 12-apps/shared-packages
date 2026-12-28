import type { GestureResponderEvent, StyleProp, ViewProps, ViewStyle } from 'react-native';

import type { LabelBaseProps } from './Label.base';

/**
 * The native `Label`: the shared contract, plus a react-native `View`'s own
 * props. `onClick` keeps its web name and `onPress` is accepted too, as on
 * `Button`; both fire. `style` is the box's: the words take their colour from
 * `color`, `error` and `disabled`.
 */
export type LabelProps = LabelBaseProps &
  Omit<ViewProps, keyof LabelBaseProps | 'style' | 'onFocus' | 'onBlur'> & {
    onClick?: (event: GestureResponderEvent) => void;
    onPress?: (event: GestureResponderEvent) => void;
    style?: StyleProp<ViewStyle>;
  };

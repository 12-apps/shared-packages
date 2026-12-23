import type { StyleProp, ViewProps, ViewStyle } from 'react-native';

import type { TransitionBaseProps } from './Transition.base';
import type { TestIdProps } from '../../../platform/test-id';

export type {
  SlideDirection,
  TransitionBaseProps,
  TransitionTiming,
  TransitionVariant,
} from './Transition.base';

/**
 * The native `Transition`: the shared contract, the outer view's own props, and
 * the four moments of a transition. On the web MUI hands each callback the DOM
 * node; there is none here, so they take no argument.
 */
export interface TransitionProps
  extends Omit<ViewProps, keyof TransitionBaseProps | 'style' | 'testID'>,
    TransitionBaseProps,
    TestIdProps {
  style?: StyleProp<ViewStyle>;
  onEnter?: () => void;
  onEntered?: () => void;
  onExit?: () => void;
  onExited?: () => void;
}

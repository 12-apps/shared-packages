import type { StyleProp, ViewStyle } from 'react-native';

import type { PasswordStrengthBaseProps } from './PasswordStrength.base';
import type { TestIdProps } from '../../../platform/test-id';

export type { PasswordRequirements } from './PasswordStrength.base';

/** The native {@link PasswordStrength}'s props: the shared contract, plus what a `View` takes. */
export interface PasswordStrengthProps extends PasswordStrengthBaseProps, TestIdProps {
  style?: StyleProp<ViewStyle>;
}

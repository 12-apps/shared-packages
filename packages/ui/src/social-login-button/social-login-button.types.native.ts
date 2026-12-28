import type { StyleProp, ViewStyle } from 'react-native';

import type { SocialLoginButtonBaseProps, SocialLoginContainerBaseProps } from './social-login-button.base';

export type {
  SocialLoginButtonBaseProps,
  SocialLoginContainerBaseProps,
  SocialProvider,
} from './social-login-button.base';

/** The native `SocialLoginButton`: the shared contract. */
export type SocialLoginButtonProps = SocialLoginButtonBaseProps;

/** The native `SocialLoginContainer`: the shared contract, plus the card's `style`. */
export type SocialLoginContainerProps = SocialLoginContainerBaseProps & {
  style?: StyleProp<ViewStyle>;
};

/** A provider logo on native. `color`, when given, draws it in that one flat colour. */
export interface SocialLogoProps {
  color?: string;
  testID?: string;
}

import type { StyleProp, ViewStyle } from 'react-native';

import type { SectionOnboardingBaseProps } from './SectionOnboarding.base';

export type {
  SectionOnboardingAction,
  SectionOnboardingBaseProps,
  SectionOnboardingHelpLink,
  SectionOnboardingStatus,
} from './SectionOnboarding.base';

/**
 * The native `SectionOnboarding`: the shared contract, plus React Native's own
 * `testID` (an alias of `dataTestId`) and a style for the root in place of the
 * web's `className`.
 */
export interface SectionOnboardingProps extends SectionOnboardingBaseProps {
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

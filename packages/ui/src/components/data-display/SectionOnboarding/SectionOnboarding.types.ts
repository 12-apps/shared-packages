import type { SectionOnboardingBaseProps } from './SectionOnboarding.base';

export type {
  SectionOnboardingAction,
  SectionOnboardingBaseProps,
  SectionOnboardingHelpLink,
  SectionOnboardingStatus,
} from './SectionOnboarding.base';

/** The web `SectionOnboarding`: the shared contract, plus a class for the root. */
export interface SectionOnboardingProps extends SectionOnboardingBaseProps {
  className?: string;
}

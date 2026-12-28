import type { PasswordStrengthBaseProps } from './PasswordStrength.base';

export type { PasswordRequirements } from './PasswordStrength.base';

/** The web {@link PasswordStrength}'s props: the shared contract, plus the DOM's test id. */
export interface PasswordStrengthProps extends PasswordStrengthBaseProps {
  'data-testid'?: string;
}

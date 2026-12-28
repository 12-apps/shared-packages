import type { PasswordStrengthCopy } from '../../../copy';

/**
 * THE CONTRACT BOTH RENDERERS HONOUR (see `Button.base.ts`).
 *
 * No MUI and no react-native here: this file ships in both declaration outputs.
 */

export interface PasswordRequirements {
  minLength?: number;
  uppercase?: boolean;
  lowercase?: boolean;
  numbers?: boolean;
  special?: boolean;
}

/** How the strength is drawn: a bar, a dial, or five steps. */
export type PasswordStrengthVariant = 'linear' | 'circular' | 'steps';

export interface PasswordStrengthBaseProps {
  /**
   * Every word the meter renders: the three headings, the five strength bands,
   * the checklist and the tips. REQUIRED: this package ships no default copy,
   * and eighteen sentences is exactly the size that used to make an English
   * default look like a component and not like a leak.
   */
  copy: PasswordStrengthCopy;
  value: string;
  showRequirements?: boolean;
  requirements?: PasswordRequirements;
  showStrengthLabel?: boolean;
  showSuggestions?: boolean;
  variant?: PasswordStrengthVariant;
  animated?: boolean;
}

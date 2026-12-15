import type { RadioGroupProps as MuiRadioGroupProps } from '@mui/material/RadioGroup/index.js';

import type { RadioGroupBaseProps } from './RadioGroup.base';

export type { RadioGroupBaseProps, RadioGroupVariant, RadioOption } from './RadioGroup.base';

/**
 * The web `RadioGroup`: the shared contract ({@link RadioGroupBaseProps}),
 * plus MUI's group props (`value`, `onChange`, `name`, `aria-*`…) and the
 * web-only surface effects.
 */
export interface RadioGroupProps extends Omit<MuiRadioGroupProps, 'color'>, RadioGroupBaseProps {
  /** Whether the label should have a glass effect */
  glassLabel?: boolean;
  /** Whether the radio group should have a glow effect */
  glow?: boolean;
  /** Whether the radio group should have glass morphism effect */
  glass?: boolean;
  /** Whether the radio group should have gradient effects */
  gradient?: boolean;
}

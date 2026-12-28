import type { PhoneInputBaseProps } from './PhoneInput.base';

export type { CountryData, PhoneInputBaseProps } from './PhoneInput.base';

/** The native `PhoneInput`'s props: the shared contract, and the hint a wrapper hands the field. */
export interface PhoneInputProps extends PhoneInputBaseProps {
  /** Read after the error or the helper text, as the hint a `Tooltip` around the field hands it. */
  accessibilityHint?: string;
}

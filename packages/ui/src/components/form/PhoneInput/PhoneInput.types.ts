import type { PhoneInputBaseProps } from './PhoneInput.base';

export type { CountryData } from './PhoneInput.base';

/** The web `PhoneInput`'s props: the shared contract and the web's own mask. */
export interface PhoneInputProps extends PhoneInputBaseProps {
  /** Apply the selected country's phone mask while typing. Default: format on blur. */
  formatAsYouType?: boolean;
}

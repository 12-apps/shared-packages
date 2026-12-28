import type { CountryCode } from 'libphonenumber-js';
import type React from 'react';
import { useState } from 'react';

import { usePhoneNumber } from './PhoneInput.logic';
import { maskAsYouType } from './PhoneInput.mask';
import type { CountryData, PhoneInputProps } from './PhoneInput.types';

// The phone number's own state, from PhoneInput.logic, with what only the web
// has: the menu's anchor and the handlers in the shape MUI's field calls them.

/** Masks the element in place, so its caret is set on the text it shows; returns that text. */
function maskInPlace(input: HTMLInputElement, country: CountryCode, inputType?: string): string {
  const masked = maskAsYouType(input.value, input.selectionStart ?? input.value.length, country, inputType);
  if (!masked) return input.value;
  input.value = masked.text;
  input.setSelectionRange(masked.caret, masked.caret);
  return masked.text;
}

export const usePhoneInput = (options: {
  defaultValue: string;
  initialCountryCode: CountryCode;
  formatAsYouType?: boolean;
  onChange?: PhoneInputProps['onChange'];
}) => {
  const { selectCountry, changeText, leaveField, ...number } = usePhoneNumber(options);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);

  const handleCountryClose = () => setAnchorEl(null);

  return {
    ...number,
    anchorEl,
    setAnchorEl,
    handleCountryClick: (event: React.MouseEvent<HTMLElement>) => setAnchorEl(event.currentTarget),
    handleCountryClose,
    handleCountrySelect: (country: CountryData) => {
      selectCountry(country);
      handleCountryClose();
    },
    handleChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      const country = options.formatAsYouType ? number.selectedCountry?.code : undefined;
      const inputType = (event.nativeEvent as Partial<InputEvent>).inputType;
      changeText(country ? maskInPlace(event.target, country, inputType) : event.target.value);
    },
    handleBlur: leaveField,
  };
};

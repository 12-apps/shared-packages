import type { CountryCode } from 'libphonenumber-js';
import type React from 'react';
import { useState } from 'react';

import { usePhoneNumber } from './PhoneInput.logic';
import type { CountryData, PhoneInputProps } from './PhoneInput.types';

// The phone number's own state, from PhoneInput.logic, with what only the web
// has: the menu's anchor and the handlers in the shape MUI's field calls them.
export const usePhoneInput = (options: {
  defaultValue: string;
  initialCountryCode: CountryCode;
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
    handleChange: (event: React.ChangeEvent<HTMLInputElement>) => changeText(event.target.value),
    handleBlur: leaveField,
  };
};

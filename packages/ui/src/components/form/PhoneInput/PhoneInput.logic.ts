import type { CountryCode } from 'libphonenumber-js';
import { useEffect, useMemo, useRef, useState } from 'react';

import { countries } from './countries';
import { detectCountryFromNumber, formatPhoneNumber, validatePhoneNumber } from './phone';
import type { CountryData, PhoneInputBaseProps } from './PhoneInput.base';
import type { PhoneInputCopy } from '../../../copy';
import { EN_US_PHONE_INPUT_COPY } from '../../../en-US.form';

/**
 * WHAT A PHONE FIELD DOES, WHATEVER DRAWS IT.
 *
 * No MUI, no DOM and no react-native here: the web's hook and field and the
 * native one read the same rules.
 */

const PHONE_INPUT_DEFAULTS = {
  variant: 'outlined',
  defaultValue: '',
  // The owner's market: a host that names no country starts at Brazil.
  countryCode: 'BR',
  floating: false,
  error: false,
  disabled: false,
  required: false,
  fullWidth: true,
} satisfies Partial<PhoneInputBaseProps>;

// Drops explicitly-undefined props before the merge, so `prop={undefined}` falls
// back to the default exactly as a destructuring default would.
const definedProps = <P extends object>(props: P): Partial<P> =>
  Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined)) as Partial<P>;

// The label and placeholder a host passes as props win; then the copy pack's;
// then the English the field has always shown.
const copyDefaults = (copy: PhoneInputCopy): Pick<PhoneInputBaseProps, 'label' | 'placeholder'> => ({
  label: copy.label ?? EN_US_PHONE_INPUT_COPY.label,
  placeholder: copy.placeholder ?? EN_US_PHONE_INPUT_COPY.placeholder,
});

/** The props with their defaults. The icon has none here: each renderer draws its own. */
export const resolvePhoneInputProps = (props: PhoneInputBaseProps) => ({
  ...PHONE_INPUT_DEFAULTS,
  ...copyDefaults(props.copy),
  ...definedProps(props),
});

// The field shows an error either because the caller says so, or because what
// has been typed does not validate and the user has moved on.
export const resolveValidation = ({
  error,
  errorMessage,
  isValid,
  value,
  isFocused,
  helper,
  countryName,
  copy,
}: {
  error: boolean;
  errorMessage?: string;
  isValid: boolean;
  value: string;
  isFocused: boolean;
  helper?: string;
  countryName?: string;
  copy: PhoneInputCopy;
}): { hasError: boolean; helperText?: string } => {
  const looksInvalid = !isValid && value !== '' && !isFocused;

  return {
    hasError: error || looksInvalid,
    helperText: errorMessage || (looksInvalid ? copy.invalidNumber(countryName || copy.unknownCountry) : helper),
  };
};

const countryOf = (code: CountryCode | undefined): CountryData | undefined => countries.find((c) => c.code === code);

/** The number, its country and whether the two go together, and what moves them. */
export const usePhoneNumber = ({
  defaultValue,
  initialCountryCode,
  formatAsYouType = false,
  onChange,
}: {
  defaultValue: string;
  initialCountryCode: CountryCode;
  /** The field masks while typing, so leaving it writes nothing out again. */
  formatAsYouType?: boolean;
  onChange?: PhoneInputBaseProps['onChange'];
}) => {
  const [value, setValue] = useState(defaultValue);
  const [selectedCountry, setSelectedCountry] = useState(countryOf(initialCountryCode) ?? countries[0]);
  const [isFocused, setIsFocused] = useState(false);
  const isValid = useMemo(
    () => selectedCountry !== undefined && validatePhoneNumber(value, selectedCountry.code),
    [value, selectedCountry],
  );
  const onChangeRef = useRef(onChange);
  const isInitialMountRef = useRef(true);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!selectedCountry) return;
    // Only a change is told: not the number the field starts with.
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }
    onChangeRef.current?.(value, isValid, selectedCountry.code);
  }, [value, isValid, selectedCountry]);

  const reformat = (country: CountryData | undefined): void => {
    if (value && country) setValue(formatPhoneNumber(value, country.code));
  };

  return {
    value,
    selectedCountry,
    isValid,
    isFocused,
    setIsFocused,
    /** Takes the country picked in the list, and writes the number its way. */
    selectCountry: (country: CountryData): void => {
      setSelectedCountry(country);
      reformat(country);
    },
    /** Takes what is typed or pasted; an international number brings its own country. */
    changeText: (text: string): void => {
      setValue(text);
      const detected = countryOf(detectCountryFromNumber(text));
      if (detected && detected.code !== selectedCountry?.code) setSelectedCountry(detected);
    },
    /** The person left the field: the number is written out in full, unless it was masked as typed. */
    leaveField: (): void => {
      setIsFocused(false);
      if (!formatAsYouType) reformat(selectedCountry);
    },
  };
};

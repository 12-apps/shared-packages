/**
 * THE CONTRACT BOTH `AddressAutocomplete` RENDERERS HONOUR.
 *
 * No MUI, no Google and no react-native here: this file ships in both declaration outputs.
 */
import type { ReactNode } from 'react';

import type { AddressAutocompleteCopy } from '../../../copy';

export interface AddressDetails {
  formatted: string;
  street: string;
  city: string;
  state: string;
  country: string;
  postalCode: string;
  coordinates: {
    lat: number;
    lng: number;
  };
}

/** One suggestion, in the shape Google's own has. A provider that splits no text leaves `structured_formatting` out. */
export interface AddressPrediction {
  place_id: string;
  description: string;
  structured_formatting?: {
    main_text: string;
    secondary_text: string;
  };
  types?: string[];
}

/** One part of an address, tagged by what it is: `route`, `locality`, `postal_code`. */
export interface AddressComponent {
  long_name: string;
  types: string[];
}

export interface AddressAutocompleteBaseProps {
  /**
   * The field's own three sentences. REQUIRED: this package ships no default
   * copy, and two of the three are read while the field is unusable because
   * Google Maps never arrived — the worst moment to speak the wrong language.
   */
  copy: AddressAutocompleteCopy;
  variant?: 'glass' | 'outlined' | 'filled';
  label?: string;
  placeholder?: string;
  icon?: ReactNode;
  onSelect: (address: AddressDetails) => void;
  floating?: boolean;
  restrictions?: {
    country?: string | string[];
    types?: string[];
  };
  error?: boolean;
  helperText?: string;
  disabled?: boolean;
  required?: boolean;
  fullWidth?: boolean;
  defaultValue?: string;
  getCurrentLocation?: boolean;
}

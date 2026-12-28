import type { AddressAutocompleteBaseProps } from './AddressAutocomplete.base';
import type { MockPrediction } from './mockPlaces';

export type { AddressDetails } from './AddressAutocomplete.base';

/// <reference types="@types/google.maps" />

// What the Autocomplete holds: a live prediction, a canned one, or — in freeSolo
// mode — the raw text.
export type AddressOptionValue =
  | string
  | google.maps.places.AutocompletePrediction
  | MockPrediction;

export type AddressPrediction = google.maps.places.AutocompletePrediction | MockPrediction;

export interface AddressAutocompleteProps extends AddressAutocompleteBaseProps {
  googleMapsApiKey: string;
}

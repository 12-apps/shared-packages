import type { AddressAutocompleteBaseProps, AddressComponent, AddressDetails, AddressPrediction } from './AddressAutocomplete.base';

export type { AddressComponent, AddressDetails, AddressPrediction } from './AddressAutocomplete.base';

/**
 * The native `AddressAutocomplete`'s props: the shared contract. `googleMapsApiKey`
 * is web only, for it loads a script: here the app binds its own provider with
 * `AddressServicesProvider`.
 */
export interface AddressAutocompleteProps extends AddressAutocompleteBaseProps {
  /** Read after the error or the helper text, as the hint a `Tooltip` around the field hands it. */
  accessibilityHint?: string;
}

export type AddressCoordinates = AddressDetails['coordinates'];

/** What was typed, and the field's own `restrictions`. */
export interface AddressPredictionsRequest {
  /** At least three characters, with no space around them. */
  input: string;
  country?: string | string[];
  types: string[];
}

/**
 * One place, as its provider tells it. The field reads all of it or none: a part
 * or a point that is there and is not as typed here is the field's own error. So
 * is a place at the location with no text at all to tell; for a pick, the
 * suggestion's own words stand in.
 */
export interface AddressPlace {
  /** The address in one line. Blank, the field keeps the suggestion's own words. */
  formatted: string;
  /** A part whose `long_name` is absent or `null` is an empty part. One with no `types` is an error. */
  components: readonly AddressComponent[];
  /** Two numbers: a provider that gives them as text needs them converted. Absent or `null`, a pick is told at `0, 0`. Not read at the location, where the device's own point is told. */
  coordinates?: AddressCoordinates;
}

/** The web's `PositionOptions`, by the same names. */
export interface AddressPositionOptions {
  enableHighAccuracy: boolean;
  /** In ms. The field gives up by itself after this long; the time starts again when the app returns to the front. */
  timeout: number;
  /** In ms: how old a known position may be. */
  maximumAge: number;
}

/**
 * THE PORT: how the app finds addresses, and the device.
 *
 * Four calls, each of which answers by a promise. A rejected promise, a call
 * that throws, or an answer that cannot be read is the field's own error
 * message; the reason is not shown.
 */
export interface AddressServices {
  /** The suggestions for a text. None is an empty list, not an error. */
  getPredictions: (request: AddressPredictionsRequest) => Promise<readonly AddressPrediction[]>;
  /** The place of a suggestion that was picked; `null` when it is gone. */
  getDetails: (prediction: AddressPrediction) => Promise<AddressPlace | null>;
  /** The address at a point; `null` when there is none. */
  reverseGeocode: (coordinates: AddressCoordinates) => Promise<AddressPlace | null>;
  /** Where the device is. It asks for the permission, and rejects when that is refused. */
  getCurrentPosition: (options: AddressPositionOptions) => Promise<AddressCoordinates>;
}

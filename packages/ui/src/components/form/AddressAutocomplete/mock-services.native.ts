import type { AddressServices } from './AddressAutocomplete.types.native';
import { MOCK_ADDRESSES, MOCK_PLACE_DETAILS, searchMockAddresses } from './mockPlaces';

/** Long enough for a loading state to be seen, short enough for a story: the web mock's own times. */
const PREDICTIONS_MS = 100;
const DETAILS_MS = 50;
const POSITION_MS = 500;

const after = <T,>(ms: number, answer: T): Promise<T> => new Promise((resolve) => setTimeout(() => resolve(answer), ms));

const placeOf = (id: string): Awaited<ReturnType<AddressServices['getDetails']>> => {
  const known = MOCK_PLACE_DETAILS[id];
  if (known === undefined) return null;
  const { lat, lng } = known.geometry.location;
  return {
    formatted: known.formatted_address,
    components: known.address_components,
    coordinates: { lat: lat(), lng: lng() },
  };
};

const HERE = placeOf(MOCK_ADDRESSES[0]?.place_id ?? '');

/** The port over the web mock's canned places. For stories and tests: the field never falls back to it. */
export const mockAddressServices: AddressServices = {
  getPredictions: ({ input }) => after(PREDICTIONS_MS, searchMockAddresses(input)),
  getDetails: ({ place_id }) => after(DETAILS_MS, placeOf(place_id)),
  reverseGeocode: () => after(0, HERE),
  getCurrentPosition: () => after(POSITION_MS, HERE?.coordinates ?? { lat: 0, lng: 0 }),
};

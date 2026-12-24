import { toAddressDetails } from './AddressAutocomplete.mapper';
import { addressOptionLabel } from './AddressAutocomplete.rules';
import type {
  AddressCoordinates,
  AddressDetails,
  AddressPlace,
  AddressPrediction,
  AddressPredictionsRequest,
  AddressServices,
} from './AddressAutocomplete.types.native';
import { positionInTime } from './address-requests.native';
import type { AddressAutocompleteCopy } from '../../../copy';

type Messages = Required<AddressAutocompleteCopy>;

/**
 * What came for a `T`. An app hands its server's JSON over, which the port's
 * types cannot hold at run time: any of it may be missing.
 */
type Loose<T> = { [Key in keyof T]?: T[Key] | null } | null | undefined;

/** An answer the field shows as an error, in its own words. */
export class Failure extends Error {}

const orFail = async <T,>(call: () => Promise<T>, words: string): Promise<T> => {
  try {
    return await call();
  } catch {
    throw new Failure(words);
  }
};

const isText = (value: unknown): value is string => typeof value === 'string';

const isPoint = (value: Loose<AddressCoordinates>): value is AddressCoordinates =>
  Number.isFinite(value?.lat) && Number.isFinite(value?.lng);

/** The field needs a suggestion's words; the split of them in two lines may be absent, and is text when it is there. */
const isPrediction = (row: Loose<AddressPrediction>): boolean => {
  const { main_text: main, secondary_text: rest } = row?.structured_formatting ?? {};
  return isText(row?.description) && [main, rest].every((line) => isText(line ?? ''));
};

const detailsOf = (place: Loose<AddressPlace>, fallback: string, point?: AddressCoordinates): AddressDetails => {
  const own = isPoint(place?.coordinates) ? place.coordinates : { lat: 0, lng: 0 };
  return toAddressDetails({
    components: place?.components ?? [],
    formatted: isText(place?.formatted) && place.formatted !== '' ? place.formatted : fallback,
    coordinates: point ?? own,
  });
};

/** The suggestions for a text. Rejects for an answer that cannot be listed. */
export async function predictionsFor(services: AddressServices, request: AddressPredictionsRequest): Promise<readonly AddressPrediction[]> {
  const rows: unknown = await services.getPredictions(request);
  if (!Array.isArray(rows) || !rows.every(isPrediction)) throw new Error('The suggestions cannot be read.');
  return rows as AddressPrediction[];
}

/** The address of a suggestion that was picked, or a `Failure`. */
export async function detailsOfPrediction(services: AddressServices, prediction: AddressPrediction, messages: Messages): Promise<AddressDetails> {
  const details = await orFail(async () => {
    const place: Loose<AddressPlace> = await services.getDetails(prediction);
    return place ? detailsOf(place, addressOptionLabel(prediction)) : null;
  }, messages.addressDetailsFailed);
  if (details === null) throw new Failure(messages.addressDetailsNotFound);
  return details;
}

/** The address where the device is, or a `Failure`. */
export async function detailsOfPosition(services: AddressServices, messages: Messages): Promise<AddressDetails> {
  const position = await orFail(() => positionInTime(services), messages.locationFailed);
  if (!isPoint(position)) throw new Failure(messages.locationFailed);
  return orFail(async () => {
    const place: Loose<AddressPlace> = await services.reverseGeocode(position);
    if (!place?.formatted && !place?.components?.length) throw new Error('There is no address there.');
    // The device's own fix is more precise than the geocoded place's.
    return detailsOf(place, '', position);
  }, messages.locationAddressFailed);
}

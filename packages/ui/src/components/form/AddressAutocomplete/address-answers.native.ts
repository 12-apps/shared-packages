import { toAddressDetails } from './AddressAutocomplete.mapper';
import { addressOptionLabel } from './AddressAutocomplete.rules';
import type {
  AddressComponent,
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

const isListOf = <T,>(value: unknown, isOne: (one: Loose<T>) => boolean): value is T[] => Array.isArray(value) && value.every(isOne);

/** The field needs a suggestion's words; the split of them in two lines may be absent, and is text when it is there. */
const isPrediction = (row: Loose<AddressPrediction>): boolean => {
  const { main_text: main, secondary_text: rest } = row?.structured_formatting ?? {};
  return isText(row?.description) && [main, rest].every((line) => isText(line ?? ''));
};

/** A part may come with no name, which the mapper reads as empty; with no types it cannot be read. */
const isPart = (part: Loose<AddressComponent>): boolean => isText(part?.long_name ?? '') && isListOf<string>(part?.types, isText);

const isBlank = (text: string): boolean => text.trim() === '';

const lineOf = (line: unknown, fallback: string): string => (isText(line) && !isBlank(line) ? line : fallback);

const hasText = ({ coordinates: _point, ...texts }: AddressDetails): boolean => !Object.values(texts).every(isBlank);

/**
 * The address in what came, or a rejection. What is absent has a stand-in: no
 * parts, `fallback` for the line, and 0, 0 for the point. What is there and
 * cannot be read has none, for the app would keep a false address and not know.
 */
const detailsOf = (place: Loose<AddressPlace>, fallback: string, known?: AddressCoordinates): AddressDetails => {
  const components = place?.components ?? [];
  const coordinates = known ?? place?.coordinates ?? { lat: 0, lng: 0 };
  if (!isListOf(components, isPart) || !isPoint(coordinates)) throw new Error('The address cannot be read.');
  const details = toAddressDetails({ components, formatted: lineOf(place?.formatted, fallback), coordinates });
  if (!hasText(details)) throw new Error('There is no address in it.');
  return details;
};

/** The suggestions for a text. Rejects for an answer that cannot be listed. */
export async function predictionsFor(services: AddressServices, request: AddressPredictionsRequest): Promise<readonly AddressPrediction[]> {
  const rows: unknown = await services.getPredictions(request);
  if (!isListOf<AddressPrediction>(rows, isPrediction)) throw new Error('The suggestions cannot be read.');
  return rows;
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
    // The device's own fix is more precise than the geocoded place's.
    return detailsOf(place, '', position);
  }, messages.locationAddressFailed);
}

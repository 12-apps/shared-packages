import * as React from 'react';

import { freeSoloAddress, toAddressDetails } from './AddressAutocomplete.mapper';
import { ADDRESS_DEBOUNCE_MS } from './AddressAutocomplete.metrics';
import { addressOptionLabel, MIN_QUERY_LENGTH } from './AddressAutocomplete.rules';
import { positionInTime, useNewestRequest, type IsCurrent } from './address-requests.native';
import type {
  AddressAutocompleteProps,
  AddressCoordinates,
  AddressDetails,
  AddressPlace,
  AddressPrediction,
  AddressServices,
} from './AddressAutocomplete.types.native';
import type { AddressAutocompleteCopy } from '../../../copy';

type Messages = Required<AddressAutocompleteCopy>;

interface FieldOptions extends Pick<AddressAutocompleteProps, 'restrictions' | 'onSelect'> {
  services: AddressServices;
  messages: Messages;
  defaultValue: string;
  disabled: boolean;
}

/** What is on its way: the suggestions, or the address the field will hold. */
type Pending = 'suggestions' | 'address' | null;

/** The rows, and the text they answer. */
interface Answer {
  text: string | null;
  rows: readonly AddressPrediction[];
}

const NO_ANSWER: Answer = { text: null, rows: [] };

export interface AddressFieldState {
  text: string;
  rows: readonly AddressPrediction[];
  /** `text` was searched for, so no rows means that there are none. */
  answered: boolean;
  open: boolean;
  activeIndex: number;
  pending: Pending;
  failure: string | null;
  setActiveIndex: (index: number) => void;
  changeText: (text: string) => void;
  pick: (prediction: AddressPrediction) => void;
  submit: () => void;
  locate: () => void;
  openList: () => void;
  closeList: () => void;
  /** An arrow key: one row down or up, round the ends; closed, the list opens. */
  step: (by: 1 | -1) => void;
}

/** Too short a text, its outer spaces not counted, is not searched for. */
export const needsMoreText = (text: string): boolean => text.trim().length <= MIN_QUERY_LENGTH;

const detailsOf = (place: AddressPlace, fallback: string, coordinates?: AddressCoordinates): AddressDetails =>
  toAddressDetails({
    components: place.components,
    formatted: place.formatted || fallback,
    coordinates: coordinates ?? place.coordinates ?? { lat: 0, lng: 0 },
  });

/** An answer the field shows as an error, in its own words. */
class Failure extends Error {}

const orFail = async <T,>(call: () => Promise<T>, words: string): Promise<T> => {
  try {
    return await call();
  } catch {
    throw new Failure(words);
  }
};

async function detailsOfPrediction(services: AddressServices, prediction: AddressPrediction, messages: Messages): Promise<AddressDetails> {
  const place = await orFail(async () => services.getDetails(prediction), messages.addressDetailsFailed);
  if (place === null) throw new Failure(messages.addressDetailsNotFound);
  return detailsOf(place, addressOptionLabel(prediction));
}

async function detailsOfPosition(services: AddressServices, messages: Messages): Promise<AddressDetails> {
  const position = await orFail(() => positionInTime(services), messages.locationFailed);
  const place = await orFail(async () => services.reverseGeocode(position), messages.locationAddressFailed);
  if (place === null) throw new Failure(messages.locationAddressFailed);
  // The device's own fix is more precise than the geocoded place's.
  return detailsOf(place, '', position);
}

/** The field's text, its suggestions and what they lead to. */
export function useAddressField(options: FieldOptions): AddressFieldState {
  const latest = React.useRef(options);
  latest.current = options;
  const [text, setText] = React.useState(options.defaultValue);
  const [answer, setAnswer] = React.useState(NO_ANSWER);
  const [open, setOpen] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const [pending, setPending] = React.useState<Pending>(null);
  const [failure, setFailure] = React.useState<string | null>(null);
  /** The text already told, or on its way to be: the return key does not tell it twice. */
  const told = React.useRef<string | null>(null);
  const ask = useNewestRequest();

  const closeList = (): void => {
    setOpen(false);
    setActiveIndex(-1);
  };

  // Off and on again, the list waits to be asked for: nothing says that the field still has the focus.
  const { disabled } = options;
  React.useEffect(() => {
    if (!disabled) return;
    setOpen(false);
    setActiveIndex(-1);
  }, [disabled]);

  const begin = (next: Pending): IsCurrent => {
    setPending(next);
    setFailure(null);
    return ask();
  };

  const fail = (words: string): void => {
    setPending(null);
    setFailure(words);
  };

  const search = async (typed: string, isCurrent: IsCurrent): Promise<void> => {
    const { services, restrictions, messages } = latest.current;
    const request = { input: typed.trim(), country: restrictions?.country, types: restrictions?.types ?? [] };
    try {
      const rows = await services.getPredictions(request);
      if (!isCurrent()) return;
      setAnswer({ text: typed, rows });
      setActiveIndex(-1);
      setPending(null);
    } catch {
      if (!isCurrent()) return;
      setAnswer(NO_ANSWER);
      fail(messages.fetchSuggestionsFailed);
    }
  };

  const changeText = (next: string): void => {
    setText(next);
    setOpen(true);
    setActiveIndex(-1);
    told.current = null;
    if (needsMoreText(next)) {
      begin(null);
      setAnswer(NO_ANSWER);
      return;
    }
    const isCurrent = begin('suggestions');
    setTimeout(() => {
      if (isCurrent()) void search(next, isCurrent);
    }, ADDRESS_DEBOUNCE_MS);
  };

  /** Fills the field with an address that is on its way, unless something newer is asked first. */
  const fill = async (address: Promise<AddressDetails>, isCurrent: IsCurrent): Promise<void> => {
    try {
      const details = await address;
      if (!isCurrent()) return;
      setPending(null);
      setText(details.formatted);
      told.current = details.formatted;
      latest.current.onSelect(details);
    } catch (reason) {
      if (!(reason instanceof Failure)) throw reason;
      if (!isCurrent()) return;
      told.current = null;
      fail(reason.message);
    }
  };

  const pick = (prediction: AddressPrediction): void => {
    const { services, messages } = latest.current;
    const label = addressOptionLabel(prediction);
    closeList();
    setAnswer(NO_ANSWER);
    setText(label);
    told.current = label;
    const isCurrent = begin('address');
    void fill(detailsOfPrediction(services, prediction, messages), isCurrent);
  };

  const locate = (): void => {
    const { services, messages } = latest.current;
    closeList();
    setAnswer(NO_ANSWER);
    const isCurrent = begin('address');
    void fill(detailsOfPosition(services, messages), isCurrent);
  };

  const submit = (): void => {
    const row = open ? answer.rows[activeIndex] : undefined;
    if (row !== undefined) {
      pick(row);
      return;
    }
    closeList();
    if (text === '' || text === told.current) return;
    begin(null);
    told.current = text;
    options.onSelect(freeSoloAddress(text));
  };

  const step = (by: 1 | -1): void => {
    const count = answer.rows.length;
    if (!open) setOpen(true);
    else if (count > 0) setActiveIndex(activeIndex === -1 && by === -1 ? count - 1 : (activeIndex + by + count) % count);
  };

  return {
    text,
    rows: answer.rows,
    answered: answer.text === text,
    open,
    activeIndex,
    pending,
    failure,
    setActiveIndex,
    changeText,
    pick,
    submit,
    locate,
    openList: () => setOpen(true),
    closeList,
    step,
  };
}

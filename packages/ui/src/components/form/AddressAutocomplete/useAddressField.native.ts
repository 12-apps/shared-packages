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

interface ListState extends Pick<AddressFieldState, 'open' | 'activeIndex' | 'setActiveIndex' | 'openList' | 'closeList'> {
  /** An arrow key among `count` rows. */
  stepAmong: (count: number, by: 1 | -1) => void;
}

/** Whether the list is open, and the row the keyboard is on. */
function useList(disabled: boolean): ListState {
  const [open, setOpen] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(-1);

  // Off and on again, the list waits to be asked for: nothing says that the field still has the focus.
  React.useEffect(() => {
    if (!disabled) return;
    setOpen(false);
    setActiveIndex(-1);
  }, [disabled]);

  return {
    open,
    activeIndex,
    setActiveIndex,
    openList: () => setOpen(true),
    closeList: () => {
      setOpen(false);
      setActiveIndex(-1);
    },
    stepAmong: (count, by) => {
      if (!open) setOpen(true);
      else if (count > 0) setActiveIndex(activeIndex === -1 && by === -1 ? count - 1 : (activeIndex + by + count) % count);
    },
  };
}

interface RequestState extends Pick<AddressFieldState, 'pending' | 'failure'> {
  /** Starts something newer than all that was asked: what is still on its way is dropped. */
  begin: (next: Pending) => IsCurrent;
  arrived: () => void;
  fail: (words: string) => void;
}

/** What is on its way, and how the last of it failed. */
function useRequest(): RequestState {
  const [pending, setPending] = React.useState<Pending>(null);
  const [failure, setFailure] = React.useState<string | null>(null);
  const ask = useNewestRequest();
  return {
    pending,
    failure,
    begin: (next) => {
      setPending(next);
      setFailure(null);
      return ask();
    },
    arrived: () => setPending(null),
    fail: (words) => {
      setPending(null);
      setFailure(words);
    },
  };
}

type Latest = React.RefObject<FieldOptions>;

interface Suggestions {
  answer: Answer;
  forget: () => void;
  search: (typed: string) => void;
}

/** The rows for the typed text, asked for once the typing stops. */
function useSuggestions(latest: Latest, request: RequestState, list: ListState): Suggestions {
  const [answer, setAnswer] = React.useState(NO_ANSWER);
  const { begin, arrived, fail } = request;
  const forget = (): void => setAnswer(NO_ANSWER);

  const ask = async (typed: string, isCurrent: IsCurrent): Promise<void> => {
    const { services, restrictions, messages } = latest.current;
    const wanted = { input: typed.trim(), country: restrictions?.country, types: restrictions?.types ?? [] };
    try {
      const rows = await services.getPredictions(wanted);
      if (!isCurrent()) return;
      setAnswer({ text: typed, rows });
      list.setActiveIndex(-1);
      arrived();
    } catch {
      if (!isCurrent()) return;
      forget();
      fail(messages.fetchSuggestionsFailed);
    }
  };

  const search = (typed: string): void => {
    if (needsMoreText(typed)) {
      begin(null);
      forget();
      return;
    }
    const isCurrent = begin('suggestions');
    setTimeout(() => {
      if (isCurrent()) void ask(typed, isCurrent);
    }, ADDRESS_DEBOUNCE_MS);
  };

  return { answer, forget, search };
}

/** The field's text, its suggestions and what they lead to. */
export function useAddressField(options: FieldOptions): AddressFieldState {
  const latest = React.useRef(options);
  latest.current = options;
  const [text, setText] = React.useState(options.defaultValue);
  /** The text already told, or on its way to be: the return key does not tell it twice. */
  const told = React.useRef<string | null>(null);
  const { stepAmong, ...list } = useList(options.disabled);
  const request = useRequest();
  const { answer, forget, search } = useSuggestions(latest, request, { stepAmong, ...list });

  const changeText = (next: string): void => {
    setText(next);
    list.openList();
    list.setActiveIndex(-1);
    told.current = null;
    search(next);
  };

  /** Fills the field with an address that is on its way, unless something newer is asked first. */
  const fill = async (address: Promise<AddressDetails>): Promise<void> => {
    list.closeList();
    forget();
    const isCurrent = request.begin('address');
    try {
      const details = await address;
      if (!isCurrent()) return;
      request.arrived();
      setText(details.formatted);
      told.current = details.formatted;
      latest.current.onSelect(details);
    } catch (reason) {
      if (!(reason instanceof Failure)) throw reason;
      if (!isCurrent()) return;
      told.current = null;
      request.fail(reason.message);
    }
  };

  const pick = (prediction: AddressPrediction): void => {
    const label = addressOptionLabel(prediction);
    setText(label);
    told.current = label;
    void fill(detailsOfPrediction(options.services, prediction, options.messages));
  };

  const submit = (): void => {
    const row = list.open ? answer.rows[list.activeIndex] : undefined;
    if (row !== undefined) {
      pick(row);
      return;
    }
    list.closeList();
    if (text === '' || text === told.current) return;
    request.begin(null);
    told.current = text;
    options.onSelect(freeSoloAddress(text));
  };

  return {
    ...list,
    text,
    rows: answer.rows,
    answered: answer.text === text,
    pending: request.pending,
    failure: request.failure,
    changeText,
    pick,
    submit,
    locate: () => void fill(detailsOfPosition(options.services, options.messages)),
    step: (by) => stepAmong(answer.rows.length, by),
  };
}

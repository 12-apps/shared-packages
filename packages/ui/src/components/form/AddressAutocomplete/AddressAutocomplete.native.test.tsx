/**
 * The native `AddressAutocomplete`: the web's rules over the port the app
 * binds. Where the list is drawn and what closes it is in `../field-list`.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, BackHandler, Platform } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AddressServicesProvider } from './address-services.native';
import { AddressAutocomplete } from './AddressAutocomplete.native';
import type { AddressAutocompleteProps, AddressPlace, AddressPrediction, AddressServices } from './AddressAutocomplete.types.native';
import { EN_US_ADDRESS_AUTOCOMPLETE_COPY as EN } from '../../../en-US.form';
import { PT_BR_ADDRESS_AUTOCOMPLETE_COPY as COPY } from '../../../pt-BR';
import { UiProvider } from '../../../provider/UiProvider.native';
import { blend } from '../../../tokens/color';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { raisedEdgeColor } from '../../../tokens/raised-paper.core';
import { BoxForm } from '../../layout/BoxForm/BoxForm.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';

/** react-native-web drops `accessibilityHint`: what a device would read is kept here. */
const hints = vi.hoisted((): (string | undefined)[] => []);
/** And so does it `hitSlop`: how far a press reaches past each pressable, by its test id. */
const reaches = vi.hoisted(() => new Map<string | undefined, unknown>());

vi.mock('react-native', async (importOriginal) => {
  const { createElement, forwardRef } = await import('react');
  const actual = await importOriginal<typeof import('react-native')>();
  const TextInput = forwardRef<import('react-native').TextInput, import('react-native').TextInputProps>((props, ref) => {
    hints.push(props.accessibilityHint);
    return createElement(actual.TextInput, { ...props, ref });
  });
  const Pressable = forwardRef<import('react-native').View, import('react-native').PressableProps>((props, ref) => {
    reaches.set(props.testID, props.hitSlop);
    return createElement(actual.Pressable, { ...props, ref });
  });
  return { ...actual, TextInput, Pressable, Platform: { ...actual.Platform, get OS() { return actual.Platform.OS; } } };
});

const prediction = (id: string, main: string, rest: string): AddressPrediction => ({
  place_id: id,
  description: `${main}, ${rest}`,
  structured_formatting: { main_text: main, secondary_text: rest },
});
const PAULISTA = prediction('p1', 'Avenida Paulista, 1000', 'São Paulo - SP, Brasil');
const AUGUSTA = prediction('p2', 'Rua Augusta, 20', 'São Paulo - SP, Brasil');
const PLACE: AddressPlace = {
  formatted: 'Av. Paulista, 1000 - Bela Vista, São Paulo - SP, 01310-100, Brasil',
  components: [
    { long_name: '1000', types: ['street_number'] },
    { long_name: 'Avenida Paulista', types: ['route'] },
    { long_name: 'São Paulo', types: ['administrative_area_level_2'] },
    { long_name: 'São Paulo', types: ['administrative_area_level_1'] },
    { long_name: 'Brasil', types: ['country'] },
    { long_name: '01310-100', types: ['postal_code'] },
  ],
  coordinates: { lat: -23.5649, lng: -46.6518 },
};
const DETAILS = {
  formatted: PLACE.formatted,
  street: '1000 Avenida Paulista',
  city: 'São Paulo',
  state: 'São Paulo',
  country: 'Brasil',
  postalCode: '01310-100',
  coordinates: PLACE.coordinates,
};
const HERE = { lat: -23.1, lng: -46.2 };

const services = {
  getPredictions: vi.fn<AddressServices['getPredictions']>(),
  getDetails: vi.fn<AddressServices['getDetails']>(),
  reverseGeocode: vi.fn<AddressServices['reverseGeocode']>(),
  getCurrentPosition: vi.fn<AddressServices['getCurrentPosition']>(),
};
const onSelect = vi.fn();

const page = (props: Partial<AddressAutocompleteProps> = {}, bound: AddressServices | null = services, theme?: UiTheme) => {
  const field = <AddressAutocomplete copy={COPY} onSelect={onSelect} {...props} />;
  return (
    <UiProvider theme={theme}>
      <PortalHost>{bound === null ? field : <AddressServicesProvider services={bound}>{field}</AddressServicesProvider>}</PortalHost>
    </UiProvider>
  );
};
const draw = (props: Partial<AddressAutocompleteProps> = {}) => render(page(props));

const lastHint = () => hints.at(-1);
const field = () => screen.getByTestId<HTMLInputElement>('address-input');
const list = () => screen.queryAllByTestId('address-suggestions-dropdown');
const row = (index: number) => screen.getByTestId(`address-suggestion-${index}`);
const chosen = () => screen.queryAllByRole('option').findIndex((each) => each.getAttribute('aria-selected') === 'true');
const alerts = () => screen.queryAllByTestId('address-alert');
const empty = () => screen.queryAllByTestId('address-suggestions-empty').map((each) => each.textContent);
/** Through the prototype: the flakiness lint flags `.focus()` (as `Tabs`' tests do). */
const focusOn = (element: HTMLElement) => act(() => HTMLElement.prototype.focus.call(element));
const settle = async (ms = 0) => {
  await act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
};
const write = (text: string) => fireEvent.change(field(), { target: { value: text } });
/** Writes a text and waits for its answer. */
const search = async (text = 'paulista') => {
  focusOn(field());
  write(text);
  await settle(300);
};
const press = (key: string, extra: object = {}) => fireEvent.keyDown(field(), { key, ...extra });
const on = (os: 'android' | 'ios') => vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os);
const locate = async () => {
  fireEvent.click(screen.getByTestId('address-current-location-button'));
  await settle();
};
/** `waitFor` needs a real clock: the fake one never ends its wait. */
const hasFocus = async () => {
  vi.useRealTimers();
  await waitFor(() => expect(field()).toHaveFocus());
};
/** A promise answered by hand. */
function held<T>(): { promise: Promise<T>; answer: (value: T) => Promise<void> } {
  const waiting: ((value: T) => void)[] = [];
  const promise = new Promise<T>((settled) => void waiting.push(settled));
  const settleWith = async (value: T) => {
    await act(async () => {
      waiting.forEach((settled) => settled(value));
      await promise;
    });
  };
  return { promise, answer: settleWith };
}

beforeEach(() => {
  vi.useFakeTimers();
  onSelect.mockReset();
  services.getPredictions.mockReset().mockResolvedValue([PAULISTA, AUGUSTA]);
  services.getDetails.mockReset().mockResolvedValue(PLACE);
  services.reverseGeocode.mockReset().mockResolvedValue(PLACE);
  services.getCurrentPosition.mockReset().mockResolvedValue(HERE);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the search', () => {
  it('waits for the typing to stop, then asks the port once, with the text trimmed and the field’s restrictions', async () => {
    draw({ restrictions: { country: ['br', 'pt'], types: ['address'] } });
    focusOn(field());
    write('pau');
    await settle(299);
    write('paul ');
    await settle(299);
    expect(services.getPredictions).not.toHaveBeenCalled();
    await settle(1);
    expect(services.getPredictions).toHaveBeenCalledExactlyOnceWith({ input: 'paul', country: ['br', 'pt'], types: ['address'] });
  });

  it('offers the suggestions on the plain paper by night, with an edge of their own (FUT-7379)', async () => {
    const dark = createUiTheme({ mode: 'dark' });
    const { paper } = dark.palette.background;
    services.getPredictions.mockResolvedValue([PAULISTA]);
    render(page({}, services, dark));
    await search();
    const [drawn] = list();
    const { backgroundColor, boxShadow } = getComputedStyle(drawn!);
    expect(blend(paper, backgroundColor, 1)).toBe(blend(paper, paper, 1));
    expect(boxShadow).toContain(raisedEdgeColor(paper, 8));
  });

  it('has no country and no types when the field restricts nothing', async () => {
    draw();
    await search();
    expect(services.getPredictions).toHaveBeenCalledExactlyOnceWith({ input: 'paulista', country: undefined, types: [] });
  });

  it.each(['', 'ab', 'ab ', '     '])('asks nothing for %j, and says that it needs three letters', async (text) => {
    draw({ defaultValue: 'x' });
    await search(text);
    expect(services.getPredictions).not.toHaveBeenCalled();
    expect(empty()).toEqual([COPY.typeToSearch]);
  });

  it('shows the spinner in the field and in the list while it waits, and the suggestions after', async () => {
    const answer = held<AddressPrediction[]>();
    services.getPredictions.mockReturnValue(answer.promise);
    draw();
    await search();
    expect(within(screen.getByRole('listbox')).getByText(COPY.loadingSuggestions!)).toBeInTheDocument();
    expect(screen.getByTestId('address-loading')).toHaveAttribute('aria-label', COPY.loadingSuggestions);
    expect(field()).not.toBeDisabled();
    await answer.answer([PAULISTA, AUGUSTA]);
    expect(screen.queryAllByTestId('address-loading')).toHaveLength(0);
    expect(within(row(0)).getByText('Avenida Paulista, 1000')).toBeInTheDocument();
    expect(within(row(0)).getByText('São Paulo - SP, Brasil')).toBeInTheDocument();
    expect(within(row(1)).getByText('Rua Augusta, 20')).toBeInTheDocument();
  });

  it('says that nothing was found, and only once it was searched for', async () => {
    services.getPredictions.mockResolvedValue([]);
    draw({ defaultValue: 'Rua Augusta' });
    focusOn(field());
    expect(list()).toHaveLength(0);
    await search('zzzzz');
    expect(empty()).toEqual([COPY.noAddressesFound]);
    expect(alerts()).toHaveLength(0);
  });

  it('is back at its first suggestion when a new answer comes, wherever a hand had scrolled the last one', async () => {
    draw();
    await search('paulista');
    const listbox = screen.getByRole('listbox');
    fireEvent.scroll(listbox, { target: { scrollTop: 120 } });
    services.getPredictions.mockResolvedValue([AUGUSTA]);
    write('augusta');
    expect(listbox).toHaveProperty('scrollTop', 120);
    await settle(300);
    expect(row(0)).toHaveTextContent('Rua Augusta');
    expect(listbox).toHaveProperty('scrollTop', 0);
  });

  it('drops an answer that comes after a newer text was asked for', async () => {
    const older = held<AddressPrediction[]>();
    services.getPredictions.mockReturnValueOnce(older.promise);
    draw();
    await search('paulista');
    await search('augusta');
    services.getPredictions.mockClear();
    expect(row(0)).toHaveTextContent('Avenida Paulista');
    await older.answer([AUGUSTA]);
    expect(row(0)).toHaveTextContent('Avenida Paulista');
  });

  it('drops an answer that comes after a text too short to search', async () => {
    const older = held<AddressPrediction[]>();
    services.getPredictions.mockReturnValueOnce(older.promise);
    draw();
    await search('paulista');
    write('pa');
    expect(screen.queryAllByTestId('address-loading')).toHaveLength(0);
    await older.answer([PAULISTA]);
    expect(empty()).toEqual([COPY.typeToSearch]);
  });

  it('drops a failure that comes after a newer text was asked for', async () => {
    const older = held<AddressPrediction[]>();
    services.getPredictions.mockReturnValueOnce(older.promise.then(() => Promise.reject(new Error('net'))));
    draw();
    await search('paulista');
    await search('augusta');
    await older.answer([]);
    await settle();
    expect(alerts()).toHaveLength(0);
    expect(row(0)).toBeInTheDocument();
  });

  it('says that it needs three letters as soon as an empty field is entered', () => {
    draw();
    focusOn(field());
    expect(empty()).toEqual([COPY.typeToSearch]);
  });

  it('shows two rows for a place given twice', async () => {
    const errors = vi.spyOn(console, 'error');
    services.getPredictions.mockResolvedValue([PAULISTA, PAULISTA]);
    draw();
    await search();
    expect(screen.getAllByRole('option')).toHaveLength(2);
    expect(errors).not.toHaveBeenCalled();
  });

  it.each([
    ['rejects', () => services.getPredictions.mockRejectedValue(new Error('quota'))],
    ['throws at once', () => services.getPredictions.mockImplementation(() => { throw new Error('no key'); })],
  ])('says so in the field when the port %s, and forgets it at the next letter', async (_name, arrange) => {
    arrange();
    draw({ helperText: 'Com número' });
    await search();
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByTestId('address-alert')).toHaveTextContent(COPY.fetchSuggestionsFailed!);
    expect(screen.queryAllByText('Com número')).toHaveLength(0);
    expect(screen.queryAllByTestId('address-loading')).toHaveLength(0);
    // The field says what went wrong: "nothing found" would be a lie.
    expect(list()).toHaveLength(0);
    services.getPredictions.mockReset().mockResolvedValue([PAULISTA]);
    write('paulist');
    expect(alerts()).toHaveLength(0);
    expect(field()).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Com número')).toBeInTheDocument();
  });
});

describe('a pick', () => {
  it('fills the field at once, asks for the place, and tells the app its parts', async () => {
    const place = held<AddressPlace | null>();
    services.getDetails.mockReturnValue(place.promise);
    draw();
    await search();
    fireEvent.click(row(0));
    await settle();
    expect(field()).toHaveValue('Avenida Paulista, 1000, São Paulo - SP, Brasil');
    expect(list()).toHaveLength(0);
    expect(screen.getByTestId('address-loading')).toBeInTheDocument();
    expect(services.getDetails).toHaveBeenCalledExactlyOnceWith(PAULISTA);
    expect(onSelect).not.toHaveBeenCalled();
    await place.answer(PLACE);
    expect(field()).toHaveValue(PLACE.formatted);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(DETAILS);
    expect(screen.queryAllByTestId('address-loading')).toHaveLength(0);
    await hasFocus();
  });

  it('leaves the focus in the field when the location button is pressed', () => {
    draw({ getCurrentLocation: true });
    expect(fireEvent.mouseDown(screen.getByTestId('address-current-location-button'))).toBe(false);
  });

  it('keeps the suggestion’s words and 0, 0 for a place with neither', async () => {
    services.getDetails.mockResolvedValue({ formatted: '', components: [] });
    draw();
    await search();
    fireEvent.click(row(1));
    await settle();
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ formatted: AUGUSTA.description, coordinates: { lat: 0, lng: 0 } }),
    );
  });

  it('drops the place when the person types again before it comes', async () => {
    const place = held<AddressPlace | null>();
    services.getDetails.mockReturnValue(place.promise);
    draw();
    await search();
    fireEvent.click(row(0));
    write('Rua');
    await place.answer(PLACE);
    expect(field()).toHaveValue('Rua');
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('drops a failure that comes after the person typed again', async () => {
    const place = held<AddressPlace | null>();
    services.getDetails.mockReturnValue(place.promise);
    draw();
    await search();
    fireEvent.click(row(0));
    write('Rua');
    await place.answer(null);
    expect(alerts()).toHaveLength(0);
  });

  it.each([
    ['is gone', () => services.getDetails.mockResolvedValue(null), COPY.addressDetailsNotFound],
    ['rejects', () => services.getDetails.mockRejectedValue(new Error('net')), COPY.addressDetailsFailed],
    ['throws at once', () => services.getDetails.mockImplementation(() => { throw new Error('net'); }), COPY.addressDetailsFailed],
  ])('says so when the place %s, and tells the app nothing', async (_name, arrange, words) => {
    arrange();
    draw();
    await search();
    fireEvent.click(row(0));
    await settle();
    expect(screen.getByTestId('address-alert')).toHaveTextContent(words!);
    expect(onSelect).not.toHaveBeenCalled();
    // The words of the suggestion stay, and the return key can still send them.
    press('Enter');
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ formatted: PAULISTA.description, street: '' }));
  });
});

describe('the current location', () => {
  it('has a button only when asked for, by its name', () => {
    const { rerender } = draw();
    expect(screen.queryAllByTestId('address-current-location-button')).toHaveLength(0);
    rerender(page({ getCurrentLocation: true }));
    expect(screen.getByRole('button', { name: COPY.useCurrentLocation })).toBeInTheDocument();
  });

  it('has a button of 24 that a finger can hit: 40 with its reach', () => {
    draw({ getCurrentLocation: true });
    expect(reaches.get('address-current-location-button')).toBe(8);
  });

  it('fills the field with the address there, at the device’s own point', async () => {
    const position = held<typeof HERE>();
    services.getCurrentPosition.mockReturnValue(position.promise);
    draw({ getCurrentLocation: true });
    await locate();
    expect(screen.getByTestId('address-loading')).toBeInTheDocument();
    await position.answer(HERE);
    await settle();
    expect(services.reverseGeocode).toHaveBeenCalledExactlyOnceWith(HERE);
    expect(field()).toHaveValue(PLACE.formatted);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith({ ...DETAILS, coordinates: HERE });
    expect(screen.getByTestId('address-current-location-button')).toBeInTheDocument();
  });

  it.each([
    ['is refused', () => services.getCurrentPosition.mockRejectedValue(new Error('denied')), COPY.locationFailed],
    ['throws at once', () => services.getCurrentPosition.mockImplementation(() => { throw new Error('none'); }), COPY.locationFailed],
    ['has no address', () => services.reverseGeocode.mockResolvedValue(null), COPY.locationAddressFailed],
    ['has an address that cannot be read', () => services.reverseGeocode.mockRejectedValue(new Error('net')), COPY.locationAddressFailed],
  ])('says so when it %s', async (_name, arrange, words) => {
    arrange();
    draw({ getCurrentLocation: true });
    await locate();
    expect(screen.getByTestId('address-alert')).toHaveTextContent(words!);
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.getByTestId('address-current-location-button')).toBeInTheDocument();
  });

  it('gives up after ten seconds, and an answer after that changes nothing', async () => {
    const position = held<typeof HERE>();
    services.getCurrentPosition.mockReturnValue(position.promise);
    draw({ getCurrentLocation: true });
    await locate();
    await settle(10_000);
    expect(screen.getByTestId('address-alert')).toHaveTextContent(COPY.locationFailed!);
    await position.answer(HERE);
    await settle();
    expect(services.reverseGeocode).not.toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('stands off with the field', () => {
    draw({ getCurrentLocation: true, disabled: true });
    const button = screen.getByTestId('address-current-location-button');
    expect(button).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(button);
    expect(services.getCurrentPosition).not.toHaveBeenCalled();
  });
});

describe('the focus, once the location button gives its place to the spinner', () => {
  const button = () => screen.getByTestId('address-current-location-button');
  const focused = () => document.activeElement;
  /** As the Enter key does it, on the button the Tab key went to: a browser sends the click between the two. */
  const pressByKey = () => {
    focusOn(button());
    expect(focused()).toBe(button());
    fireEvent.keyDown(button(), { key: 'Enter' });
    fireEvent.click(button(), { detail: 0 });
    fireEvent.keyUp(document.activeElement!, { key: 'Enter' });
  };

  it.each([
    ['an address', () => undefined, PLACE.formatted, 0],
    ['a refusal', () => services.getCurrentPosition.mockRejectedValue(new Error('denied')), '', 1],
    ['no address there', () => services.reverseGeocode.mockResolvedValue(null), '', 1],
    ['no answer in ten seconds', () => services.getCurrentPosition.mockReturnValue(held<typeof HERE>().promise), '', 1],
  ])('is in the field after a key pressed it, while it locates and after %s, with no list', async (_name, arrange, text, failures) => {
    arrange();
    draw({ getCurrentLocation: true });
    pressByKey();
    expect(screen.getByTestId('address-loading')).toBeInTheDocument();
    expect(focused()).toBe(field());
    expect(list()).toHaveLength(0);
    await settle(10_000);
    expect(button()).toBeInTheDocument();
    expect(field()).toHaveValue(text);
    expect(alerts()).toHaveLength(failures);
    expect(focused()).toBe(field());
    expect(list()).toHaveLength(0);
    await hasFocus();
  });

  it('goes to the field when the mouse presses a button that already had it', async () => {
    draw({ getCurrentLocation: true });
    focusOn(button());
    await locate();
    await hasFocus();
    expect(list()).toHaveLength(0);
  });

  it('stays out of the field for a touch, so that no keyboard comes up', async () => {
    draw({ getCurrentLocation: true });
    await locate();
    expect(onSelect).toHaveBeenCalledOnce();
    expect(focused()).toBe(document.body);
    expect(list()).toHaveLength(0);
  });

  it('stays out of the field for a touch on a button that had the focus before', async () => {
    draw({ getCurrentLocation: true });
    focusOn(button());
    act(() => HTMLElement.prototype.blur.call(button()));
    await locate();
    expect(onSelect).toHaveBeenCalledOnce();
    expect(focused()).toBe(document.body);
  });

  it('is not taken back for an answer that comes after the person went on', async () => {
    const position = held<typeof HERE>();
    services.getCurrentPosition.mockReturnValue(position.promise);
    render(<>{page({ getCurrentLocation: true })}<button type="button">Salvar</button></>);
    pressByKey();
    const next = screen.getByRole('button', { name: 'Salvar' });
    focusOn(next);
    await position.answer(HERE);
    await settle();
    expect(field()).toHaveValue(PLACE.formatted);
    expect(focused()).toBe(next);
  });

  it('is asked of nothing once the field goes away while it locates', async () => {
    const errors = vi.spyOn(console, 'error');
    const position = held<typeof HERE>();
    services.getCurrentPosition.mockReturnValue(position.promise);
    const { unmount } = draw({ getCurrentLocation: true });
    pressByKey();
    expect(focused()).toBe(field());
    unmount();
    await position.answer(HERE);
    await settle();
    expect(focused()).toBe(document.body);
    expect(onSelect).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
  });

  it('opens no list when a device tells of it late, with the location still on its way', async () => {
    services.getCurrentPosition.mockReturnValue(held<typeof HERE>().promise);
    draw({ getCurrentLocation: true });
    await locate();
    focusOn(field());
    expect(list()).toHaveLength(0);
  });
});

describe('an answer the port’s types do not allow, as JSON may be', () => {
  /** What the port answers at run time, whatever its types say. */
  const json = (value: unknown): never => value as never;
  /** The shape of an address with nothing to read in its place. */
  const partless = { street: '', city: '', state: '', country: '', postalCode: '' };

  it.each([
    ['nothing', undefined],
    ['null', null],
    ['an object', { predictions: [] }],
    ['a row that is null', [PAULISTA, null]],
    ['a row with no words', [{ place_id: 'p1' }]],
    ['a row whose first line is not a text', [{ ...PAULISTA, structured_formatting: { main_text: {}, secondary_text: '' } }]],
    ['a row whose second line is not a text', [{ ...PAULISTA, structured_formatting: { main_text: '', secondary_text: 7 } }]],
  ])('is a failed search for suggestions that are %s, and the next search works', async (_name, answer) => {
    services.getPredictions.mockResolvedValueOnce(json(answer));
    draw();
    await search();
    expect(screen.getByTestId('address-alert')).toHaveTextContent(COPY.fetchSuggestionsFailed!);
    expect(screen.queryAllByTestId('address-loading')).toHaveLength(0);
    expect(list()).toHaveLength(0);
    await search('augusta');
    expect(alerts()).toHaveLength(0);
    expect(screen.getAllByRole('option')).toHaveLength(2);
  });

  it.each([
    ['whose split is null', null],
    ['whose two lines are null', { main_text: null, secondary_text: null }],
  ])('draws suggestions %s from their description', async (_name, split) => {
    services.getPredictions.mockResolvedValue(json([{ ...PAULISTA, structured_formatting: split }]));
    draw();
    await search();
    expect(within(row(0)).getByText('Avenida Paulista')).toBeInTheDocument();
  });

  /** Points that are there and are not two numbers. */
  const badPoints: [string, unknown][] = [
    ['two texts', { lat: '-23.5', lng: '-46.6' }],
    ['a latitude alone', { lat: -23.5 }],
    ['a longitude that is null', { lat: -23.5, lng: null }],
    ['a longitude that is a text', { lat: -23.5, lng: '-46.6' }],
    ['a latitude that is a text', { lat: '-23.5', lng: -46.6 }],
    ['a latitude that is NaN', { lat: NaN, lng: -46.6 }],
    ['a longitude that is NaN', { lat: -23.5, lng: NaN }],
    ['a list', [-23.5, -46.6]],
    ['an empty object', {}],
    ['a text', '-23.5,-46.6'],
  ];
  /** Parts that cannot be read, each next to a line that can. */
  const badParts: [string, unknown][] = [
    ['a number for its words', { long_name: 7, types: ['locality'] }],
    ['an object for its words', { long_name: { a: 1 }, types: ['locality'] }],
    ['null for its types', { long_name: 'São Paulo', types: null }],
    ['no types', { long_name: 'São Paulo' }],
    ['a text for its types', { long_name: 'São Paulo', types: 'locality' }],
    ['a type that is not a text', { long_name: 'São Paulo', types: ['locality', 7] }],
  ];
  /** The part comes last, after one of every type that is told: the mapper alone would never reach it. */
  const withPart = (part: unknown) => ({
    formatted: 'Rua A, SP',
    components: [...PLACE.components, { long_name: 'São Paulo', types: ['locality'] }, part],
    coordinates: HERE,
  });

  const badPlaces: [string, unknown, string | undefined][] = [
    ['nothing', undefined, COPY.addressDetailsNotFound],
    ['one with a part of no type', { formatted: 'Rua A', components: [{ long_name: 'A' }] }, COPY.addressDetailsFailed],
    ['one whose parts are not a list', { formatted: 'Rua A', components: {} }, COPY.addressDetailsFailed],
    ...badPoints.map(([name, coordinates]): [string, unknown, string | undefined] => [`one whose point is ${name}`, { ...PLACE, coordinates }, COPY.addressDetailsFailed]),
    ...badParts.map(([name, part]): [string, unknown, string | undefined] => [`one with a part that has ${name}`, withPart(part), COPY.addressDetailsFailed]),
  ];

  it.each(badPlaces)('is a failed pick for a place that is %s, and the text stays', async (_name, answer, words) => {
    services.getDetails.mockResolvedValue(json(answer));
    draw();
    await search();
    fireEvent.click(row(0));
    await settle();
    expect(screen.getByTestId('address-alert')).toHaveTextContent(words!);
    expect(screen.queryAllByTestId('address-loading')).toHaveLength(0);
    expect(field()).toHaveValue(PAULISTA.description);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('is a failed pick when neither the place nor its suggestion has a word to read', async () => {
    services.getPredictions.mockResolvedValue([{ place_id: 'p1', description: ' ' }]);
    services.getDetails.mockResolvedValue({ formatted: '', components: [], coordinates: HERE });
    draw();
    await search();
    fireEvent.click(row(0));
    await settle();
    expect(screen.getByTestId('address-alert')).toHaveTextContent(COPY.addressDetailsFailed!);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it.each([
    ['no parts', { formatted: 'Rua A, SP', coordinates: HERE }, { formatted: 'Rua A, SP', coordinates: HERE }],
    ['null parts', { formatted: 'Rua A, SP', components: null, coordinates: null }, { formatted: 'Rua A, SP', coordinates: { lat: 0, lng: 0 } }],
    ['nothing in it', {}, { formatted: PAULISTA.description, coordinates: { lat: 0, lng: 0 } }],
    ['words that are not a text', { formatted: 7 }, { formatted: PAULISTA.description, coordinates: { lat: 0, lng: 0 } }],
    ['blank words', { formatted: '  ' }, { formatted: PAULISTA.description, coordinates: { lat: 0, lng: 0 } }],
  ])('fills the field from a picked place with %s, as far as it can be read', async (_name, answer, told) => {
    services.getDetails.mockResolvedValue(json(answer));
    draw();
    await search();
    fireEvent.click(row(0));
    await settle();
    expect(onSelect).toHaveBeenCalledExactlyOnceWith({ ...partless, ...told });
    expect(field()).toHaveValue(told.formatted);
    expect(screen.queryAllByTestId('address-loading')).toHaveLength(0);
    expect(alerts()).toHaveLength(0);
  });

  it('fills the field from a place at the location with no parts', async () => {
    services.reverseGeocode.mockResolvedValue(json({ formatted: 'Rua A, SP' }));
    draw({ getCurrentLocation: true });
    await locate();
    expect(onSelect).toHaveBeenCalledExactlyOnceWith({ ...partless, formatted: 'Rua A, SP', coordinates: HERE });
    expect(field()).toHaveValue('Rua A, SP');
    expect(screen.queryAllByTestId('address-loading')).toHaveLength(0);
  });

  it.each([
    ['an empty', ''],
    ['a blank', '  '],
    ['a number for its', 7],
  ])('tells the parts of a place at the location that has %s line', async (_name, formatted) => {
    services.reverseGeocode.mockResolvedValue(json({ formatted, components: PLACE.components }));
    draw({ getCurrentLocation: true });
    await locate();
    expect(onSelect).toHaveBeenCalledExactlyOnceWith({ ...DETAILS, formatted: '', coordinates: HERE });
  });

  it.each([
    ['street', { street: 'X' }, 'route'],
    ['city', { city: 'X' }, 'locality'],
    ['state', { state: 'X' }, 'administrative_area_level_1'],
    ['country', { country: 'X' }, 'country'],
    ['postal code', { postalCode: 'X' }, 'postal_code'],
  ])('tells a place at the location of which the %s is all there is', async (_name, told, type) => {
    services.reverseGeocode.mockResolvedValue({ formatted: '', components: [{ long_name: 'X', types: [type] }] });
    draw({ getCurrentLocation: true });
    await locate();
    expect(onSelect).toHaveBeenCalledExactlyOnceWith({ ...partless, ...told, formatted: '', coordinates: HERE });
  });

  it.each([
    ['null for its name', { long_name: null, types: ['route'] }],
    ['no name', { types: ['route'] }],
  ])('tells an address with that part empty when a part has %s, picked or at the location', async (_name, part) => {
    const partlyNamed = { formatted: 'Santos, SP', components: [part, { long_name: 'Santos', types: ['locality'] }], coordinates: HERE };
    const told = { ...partless, formatted: 'Santos, SP', city: 'Santos', coordinates: HERE };
    services.getDetails.mockResolvedValue(json(partlyNamed));
    services.reverseGeocode.mockResolvedValue(json(partlyNamed));
    draw({ getCurrentLocation: true });
    await search();
    fireEvent.click(row(0));
    await settle();
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(told);
    expect(field()).toHaveValue('Santos, SP');
    await locate();
    expect(onSelect.mock.calls).toEqual([[told], [told]]);
    expect(alerts()).toHaveLength(0);
  });

  it('tells the device’s own point, whatever point the place at the location has', async () => {
    services.reverseGeocode.mockResolvedValue(json({ ...PLACE, coordinates: { lat: '-23.5' } }));
    draw({ getCurrentLocation: true });
    await locate();
    expect(onSelect).toHaveBeenCalledExactlyOnceWith({ ...DETAILS, coordinates: HERE });
  });

  const badAddresses: [string, unknown][] = [
    ['that is nothing', undefined],
    ['with nothing in it', {}],
    ['with a part of no type', { formatted: 'Rua A', components: [null] }],
    ['with a number for its line', { formatted: 7 }],
    ['with an object for its line', { formatted: { a: 1 } }],
    ['with a blank line', { formatted: '  ' }],
    ['with a blank line and a blank part', { formatted: '', components: [{ long_name: ' ', types: ['locality'] }] }],
    ['with no line, and no part that the field tells', { components: [{ long_name: 'X', types: ['premise'] }] }],
    ...badParts.map(([name, part]): [string, unknown] => [`with a part that has ${name}`, withPart(part)]),
  ];

  it.each(badAddresses)('is a failed location for an address %s, and the text stays', async (_name, answer) => {
    services.reverseGeocode.mockResolvedValue(json(answer));
    draw({ getCurrentLocation: true, defaultValue: 'Rua Augusta' });
    await locate();
    expect(screen.getByTestId('address-alert')).toHaveTextContent(COPY.locationAddressFailed!);
    expect(screen.queryAllByTestId('address-loading')).toHaveLength(0);
    expect(field()).toHaveValue('Rua Augusta');
    expect(onSelect).not.toHaveBeenCalled();
  });

  it.each([
    ['nothing', undefined],
    ['an object with no point', { coords: HERE }],
    ...badPoints,
  ])('is a failed location for a position that is %s, and the text stays', async (_name, answer) => {
    services.getCurrentPosition.mockResolvedValue(json(answer));
    draw({ getCurrentLocation: true, defaultValue: 'Rua Augusta' });
    await locate();
    expect(screen.getByTestId('address-alert')).toHaveTextContent(COPY.locationFailed!);
    expect(services.reverseGeocode).not.toHaveBeenCalled();
    expect(screen.queryAllByTestId('address-loading')).toHaveLength(0);
    expect(field()).toHaveValue('Rua Augusta');
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe('what is typed and sent as it is', () => {
  it('is told once, as an address with no parts', () => {
    draw();
    focusOn(field());
    press('Enter');
    expect(onSelect).not.toHaveBeenCalled();
    write('Sítio do Vô, km 12');
    press('Enter');
    press('Enter');
    expect(onSelect).toHaveBeenCalledExactlyOnceWith({
      formatted: 'Sítio do Vô, km 12', street: '', city: '', state: '', country: '', postalCode: '', coordinates: { lat: 0, lng: 0 },
    });
    expect(list()).toHaveLength(0);
  });

  it('lets the search that was on its way go on, and lists its answer when the list is opened again', async () => {
    draw();
    await search('paulista');
    services.getPredictions.mockResolvedValue([AUGUSTA]);
    write('augusta');
    press('Enter');
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ formatted: 'augusta' }));
    await settle(300);
    expect(services.getPredictions).toHaveBeenLastCalledWith(expect.objectContaining({ input: 'augusta' }));
    expect(screen.queryAllByTestId('address-loading')).toHaveLength(0);
    expect(list()).toHaveLength(0);
    fireEvent.click(field());
    expect(screen.getAllByRole('option')).toHaveLength(1);
    expect(row(0)).toHaveTextContent('Rua Augusta, 20');
  });

  it('keeps the answer of a search that was already sent', async () => {
    const answer = held<AddressPrediction[]>();
    draw();
    await search('paulista');
    services.getPredictions.mockReturnValue(answer.promise);
    await search('augusta');
    press('Enter');
    await answer.answer([AUGUSTA]);
    fireEvent.click(field());
    expect(screen.getAllByRole('option')).toHaveLength(1);
    expect(row(0)).toHaveTextContent('Rua Augusta, 20');
  });

  it('drops a location that was on its way', async () => {
    const position = held<typeof HERE>();
    services.getCurrentPosition.mockReturnValue(position.promise);
    draw({ getCurrentLocation: true, defaultValue: 'Sítio do Vô' });
    await locate();
    press('Enter');
    expect(screen.queryAllByTestId('address-loading')).toHaveLength(0);
    await position.answer(HERE);
    await settle();
    expect(field()).toHaveValue('Sítio do Vô');
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ formatted: 'Sítio do Vô' }));
  });

  it('is told again once it was changed and typed again', () => {
    draw();
    focusOn(field());
    write('Sítio do Vô');
    press('Enter');
    write('Sítio');
    write('Sítio do Vô');
    press('Enter');
    expect(onSelect.mock.calls.map(([address]) => address.formatted)).toEqual(['Sítio do Vô', 'Sítio do Vô']);
  });

  it('is not the words of a picked suggestion whose place is on its way', async () => {
    const place = held<AddressPlace | null>();
    services.getDetails.mockReturnValue(place.promise);
    draw();
    await search();
    fireEvent.click(row(0));
    await settle();
    press('Enter');
    expect(onSelect).not.toHaveBeenCalled();
    await place.answer(PLACE);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(DETAILS);
  });

  it('is not told again for an address that was picked', async () => {
    draw();
    await search();
    fireEvent.click(row(0));
    await settle();
    press('Enter');
    expect(onSelect).toHaveBeenCalledOnce();
  });
});

describe('keys', () => {
  it('walk the rows, round both ends, and Enter picks the one they are on', async () => {
    draw();
    await search();
    expect(chosen()).toBe(-1);
    press('ArrowUp');
    expect(chosen()).toBe(1);
    press('ArrowDown');
    expect(chosen()).toBe(0);
    press('ArrowUp');
    expect(chosen()).toBe(1);
    expect(press('ArrowUp')).toBe(false);
    press('Enter');
    await settle();
    expect(services.getDetails).toHaveBeenCalledExactlyOnceWith(PAULISTA);
    expect(onSelect).toHaveBeenCalledOnce();
  });

  it('keep the Enter that picks a row from a form around, and send it with a text of the person, as on the web', async () => {
    const onSend = vi.fn();
    render(<BoxForm onSend={onSend}>{page()}</BoxForm>);
    await search();
    press('ArrowDown');
    press('Enter');
    await settle();
    expect(onSelect).toHaveBeenCalledOnce();
    expect(onSend).not.toHaveBeenCalled();
    write('Rua Nova, 5');
    press('Enter');
    expect(onSelect).toHaveBeenCalledTimes(2);
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it('close the list with one Escape, keep the text, and open it again with an arrow', async () => {
    draw();
    await search();
    press('ArrowDown');
    expect(press('Escape')).toBe(false);
    expect(list()).toHaveLength(0);
    expect(field()).toHaveValue('paulista');
    // With no list, Escape is for whatever is around the field.
    expect(press('Escape')).toBe(true);
    press('ArrowDown');
    expect(list()).toHaveLength(1);
    expect(chosen()).toBe(-1);
  });

  it('are left to an input method still composing', async () => {
    draw();
    await search();
    press('ArrowDown', { isComposing: true });
    expect(chosen()).toBe(-1);
  });

  it('send the text, and pick no row, once the list was left', async () => {
    draw();
    await search();
    press('ArrowDown');
    act(() => HTMLElement.prototype.blur.call(field()));
    expect(list()).toHaveLength(0);
    focusOn(field());
    expect(chosen()).toBe(-1);
    press('Enter');
    expect(services.getDetails).not.toHaveBeenCalled();
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ formatted: 'paulista' }));
  });
});

describe('what is left of an older text', () => {
  it('is no old rows to open while a picked place is on its way', async () => {
    services.getDetails.mockReturnValue(held<AddressPlace>().promise);
    draw();
    await search();
    press('ArrowDown');
    press('Enter');
    await settle();
    expect(list()).toHaveLength(0);
    fireEvent.click(field());
    expect(list()).toHaveLength(0);
  });

  it('is no list once the location is asked for', async () => {
    services.getCurrentPosition.mockReturnValue(held<typeof HERE>().promise);
    draw({ getCurrentLocation: true });
    focusOn(field());
    expect(empty()).toEqual([COPY.typeToSearch]);
    await locate();
    expect(list()).toHaveLength(0);
  });

  it('is no list once the text is sent as it is', async () => {
    draw();
    await search();
    press('Enter');
    expect(onSelect).toHaveBeenCalledOnce();
    expect(list()).toHaveLength(0);
  });

  it('is no row for the return key to pick once more is typed', async () => {
    draw();
    await search();
    press('ArrowDown');
    write('paulista 9');
    press('Enter');
    expect(services.getDetails).not.toHaveBeenCalled();
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ formatted: 'paulista 9' }));
  });

  it('is no active row among the rows of the new text', async () => {
    draw();
    await search();
    write('paulista 9');
    press('ArrowDown');
    expect(chosen()).toBe(0);
    await settle(300);
    expect(screen.queryAllByRole('option')).toHaveLength(2);
    expect(chosen()).toBe(-1);
  });

  it('is no older onSelect: a place goes to the one the field has when it comes', async () => {
    const place = held<AddressPlace>();
    services.getDetails.mockReturnValue(place.promise);
    const newer = vi.fn();
    const view = draw();
    await search();
    press('ArrowDown');
    press('Enter');
    view.rerender(page({ onSelect: newer }));
    await place.answer(PLACE);
    expect(newer).toHaveBeenCalledExactlyOnceWith(DETAILS);
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe('the list', () => {
  it('names the field, the list and the row under the mouse', async () => {
    draw({ label: 'Entrega' });
    expect(field()).toHaveAttribute('role', 'combobox');
    expect(field()).toHaveAttribute('aria-label', 'Entrega');
    expect(field()).toHaveAttribute('aria-expanded', 'false');
    expect(field()).not.toHaveAttribute('aria-controls');
    expect(field()).toHaveAttribute('aria-autocomplete', 'list');
    await search();
    const named = (attribute: string) => document.getElementById(field().getAttribute(attribute) ?? '');
    expect(field()).toHaveAttribute('aria-expanded', 'true');
    expect(named('aria-controls')).toBe(screen.getByRole('listbox', { name: 'Entrega' }));
    expect(field()).not.toHaveAttribute('aria-activedescendant');
    fireEvent.pointerEnter(row(1));
    fireEvent.mouseEnter(row(1));
    expect(named('aria-activedescendant')).toBe(screen.getByRole('option', { name: /Rua Augusta/ }));
  });

  it('opens again on a press in the field that still has the focus', async () => {
    draw();
    await search();
    press('Escape');
    fireEvent.click(field());
    expect(list()).toHaveLength(1);
  });

  it('closes on Android’s Back, which then goes to the screen', async () => {
    on('android');
    const backs = new Set<() => boolean | null | undefined>();
    vi.spyOn(BackHandler, 'addEventListener').mockImplementation((_name, handler) => {
      backs.add(handler);
      return { remove: () => void backs.delete(handler) };
    });
    const back = () => [...backs].reverse().some((handler) => handler() === true);
    draw();
    await search();
    act(() => void expect(back()).toBe(true));
    expect(list()).toHaveLength(0);
    expect(back()).toBe(false);
  });

  it('closes with the field turned off, and typing opens it again once the field is back on', async () => {
    const { rerender } = draw();
    await search();
    rerender(page({ disabled: true }));
    expect(field()).toBeDisabled();
    expect(list()).toHaveLength(0);
    rerender(page());
    expect(list()).toHaveLength(0);
    // Its focus never left, so no focus event comes.
    write('augusta');
    await settle(300);
    expect(list()).toHaveLength(1);
    press('Escape');
    fireEvent.click(field());
    expect(list()).toHaveLength(1);
  });

  it('is of the last text, when the field goes away in the middle of a search and of a pick', async () => {
    const errors = vi.spyOn(console, 'error');
    const place = held<AddressPlace | null>();
    services.getDetails.mockReturnValue(place.promise);
    const { unmount } = draw();
    await search();
    fireEvent.click(row(0));
    unmount();
    await place.answer(PLACE);
    expect(onSelect).not.toHaveBeenCalled();
    const second = draw();
    services.getPredictions.mockClear();
    write('paulista');
    second.unmount();
    await settle(300);
    expect(services.getPredictions).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
  });
});

describe('the field', () => {
  it('stands off with its own error, and never makes an address up, where the app bound no services', () => {
    render(page({ defaultValue: 'Rua Augusta', helperText: 'Com número' }, null));
    expect(field()).toBeDisabled();
    expect(field()).toHaveValue('Rua Augusta');
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(COPY.mapsApiLoadFailed!)).toBeInTheDocument();
    expect(screen.getByTestId('address-alert')).toHaveTextContent(COPY.mapsLoadFailed!);
    expect(screen.queryAllByText('Com número')).toHaveLength(0);
    expect(lastHint()).toBe(COPY.mapsApiLoadFailed);
  });

  it('says its label and placeholder in the copy’s words, then in English, and the caller’s win', () => {
    const { rerender } = draw();
    expect(field()).toHaveAttribute('aria-label', COPY.label);
    expect(field()).toHaveAttribute('placeholder', COPY.placeholder);
    rerender(page({ copy: undefined as never }));
    expect(field()).toHaveAttribute('aria-label', EN.label);
    rerender(page({ label: 'Cobrança', placeholder: 'Rua e número' }));
    expect(field()).toHaveAttribute('aria-label', 'Cobrança');
    expect(field()).toHaveAttribute('placeholder', 'Rua e número');
  });

  it('hides the label of a floating field, and keeps its name', () => {
    const { rerender } = draw({ label: 'Entrega' });
    expect(screen.getByText('Entrega')).toBeInTheDocument();
    rerender(page({ label: 'Entrega', floating: true }));
    expect(screen.queryAllByText('Entrega')).toHaveLength(0);
    expect(field()).toHaveAttribute('aria-label', 'Entrega');
  });

  it('is required, in error and with the platform’s own suggestions off', () => {
    draw({ required: true, error: true });
    expect(field()).toHaveAttribute('aria-required', 'true');
    expect(field()).toHaveAttribute('aria-invalid', 'true');
    expect(field()).toHaveAttribute('autocomplete', 'off');
    expect(field()).toHaveAttribute('autocorrect', 'off');
  });

  it('takes the caller’s icon, a pin without one, and none for null', () => {
    const glyphs = () => screen.getByTestId('address-autocomplete-container').querySelectorAll('svg').length;
    const { rerender } = draw();
    expect(glyphs()).toBe(1);
    rerender(page({ icon: 'CEP' }));
    expect(screen.getByText('CEP')).toBeInTheDocument();
    expect(glyphs()).toBe(0);
    rerender(page({ icon: null }));
    expect(screen.queryAllByText('CEP')).toHaveLength(0);
    expect(glyphs()).toBe(0);
  });
});

describe('the box', () => {
  /** The box round the text, and the whole field round that. */
  const box = () => field().closest<HTMLElement>('[style*="border-bottom-width"]')!;

  it.each([
    ['outlined', { top: '1px', washed: false }],
    ['filled', { top: '', washed: true }],
    ['glass', { top: '1px', washed: true }],
  ] as const)('is the %s one', (variant, drawn) => {
    draw({ variant });
    const { borderTopWidth, backgroundColor } = box().style;
    expect({ top: borderTopWidth, washed: backgroundColor !== '' }).toEqual(drawn);
  });

  it('is as wide as its text needs with fullWidth off', () => {
    const shrunk = () => [...screen.getByTestId('address-autocomplete-container').querySelectorAll('*')]
      .filter((each) => getComputedStyle(each).alignSelf === 'flex-start' && each.contains(field())).length;
    const { rerender } = draw();
    expect(shrunk()).toBe(0);
    rerender(page({ fullWidth: false }));
    expect(shrunk()).toBe(1);
  });
});

describe('what a screen reader is told', () => {
  const refused = async () => {
    services.getPredictions.mockRejectedValue(new Error('net'));
    await search();
  };
  const levels = () => [...document.querySelectorAll('[aria-live]')]
    .filter((each) => each.textContent === COPY.fetchSuggestionsFailed)
    .map((each) => each.getAttribute('aria-live'));

  it('is the line under the field, in a browser', async () => {
    draw({ helperText: 'Com número' });
    const described = () => document.getElementById(field().getAttribute('aria-describedby') ?? '');
    expect(described()).toHaveTextContent('Com número');
    await refused();
    expect(described()).toHaveTextContent(COPY.fetchSuggestionsFailed!);
    // The alert says it: a second region would say it twice.
    expect(screen.getByRole('alert')).toHaveTextContent(COPY.fetchSuggestionsFailed!);
    expect(described()?.querySelectorAll('[aria-live]')).toHaveLength(0);
  });

  it('is the same line as the field’s hint on a device, before the one a Tooltip round it hands over', async () => {
    draw({ helperText: 'Com número', accessibilityHint: 'Só no Brasil' });
    expect(lastHint()).toBe('Com número Só no Brasil');
    await refused();
    expect(lastHint()).toBe(`${COPY.fetchSuggestionsFailed} Só no Brasil`);
  });

  it('is the error once on Android, from the line under the field', async () => {
    on('android');
    draw();
    await refused();
    expect(levels()).toEqual(['polite', 'off']);
  });

  it('is the error outright on iOS, without cutting what is being said', async () => {
    const announce = vi.fn();
    Object.assign(AccessibilityInfo, { announceForAccessibilityWithOptions: announce });
    on('ios');
    draw();
    await refused();
    expect(announce).toHaveBeenLastCalledWith(COPY.fetchSuggestionsFailed, { queue: true });
    expect(announce.mock.calls.filter(([text]) => text === COPY.fetchSuggestionsFailed)).toHaveLength(1);
  });

  it('is how many suggestions there are, then the one under the cursor, or the message', async () => {
    on('android');
    draw();
    const said = () => [...document.querySelectorAll('[aria-live="polite"]')].map((each) => each.textContent).filter(Boolean);
    await search();
    expect(said()).toEqual(['2']);
    press('ArrowDown');
    expect(said()).toEqual([`2, ${PAULISTA.description}`]);
    write('pa');
    expect(said()).toEqual([COPY.typeToSearch]);
  });
});

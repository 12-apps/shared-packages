// @vitest-environment jsdom
/**
 * The on-request step's UF (FUT-7583): a state field beside Cidade, prefilled
 * from the form's, so a town the form has with no state is still searched once
 * the person types the state. A town with no state is left out of the query,
 * the street is searched alone, and the step says why under the UF.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { StreetSearchResult } from '../../core/types';
import { resolvePostalCodeConfig, type PostalCodeConfig } from '../config';
import { requiredBlockTestIds } from '../required-block';
import { searchStepTestIds } from '../search-step';
import { PREFIX, WORDS as WORDS_LOOKUP, value } from './harness';
import { DOOR, STAFF, STEP, StaffForm, candidate, flush, found, type Search } from './staff-harness';

const WORDS = { ...STAFF, ...STEP };
const step = (): ReturnType<typeof searchStepTestIds> => searchStepTestIds(PREFIX);
const block = (): ReturnType<typeof requiredBlockTestIds> => requiredBlockTestIds(PREFIX);
const input = (id: string): HTMLInputElement => screen.getByTestId(id) as HTMLInputElement;
const hint = (): string | null => screen.queryByTestId(step().stateNeeded)?.textContent ?? null;

/** pt-BR, as the package words them when the host leaves them out. */
const DEFAULT_STATE = 'UF';
const DEFAULT_STATE_NEEDED = 'Preencha a UF para buscar nesta cidade.';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
});
afterEach(() => {
  vi.useRealTimers();
});

const answering = (answer: StreetSearchResult): Search => vi.fn(async () => answer);
const two = found([candidate('01310100', 'Avenida Paulista', 'até 500'), candidate('01310200', 'Avenida Paulista', 'de 501 ao fim')]);
const NO_STATE = { ...DOOR, street: 'Avenida Paulista', state: '' };

function form(search: Search, isPhone: boolean, extra: Partial<Parameters<typeof StaffForm>[0]> = {}): void {
  render(<StaffForm initial={DOOR} search={search} streetSearch="onRequest" words={WORDS} isPhone={isPhone} {...extra} />);
}

async function open(): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByTestId(step().trigger));
  });
  await flush();
}

async function ask(): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByTestId(step().search));
  });
  await flush();
}

async function enterOn(id: string): Promise<void> {
  await act(async () => {
    fireEvent.keyDown(input(id), { key: 'Enter' });
  });
  await flush();
}

describe.each([
  ['an inline panel', false],
  ['a bottom sheet', true],
])('the step as %s, with its UF', (_name, isPhone) => {
  it('draws a UF beside Cidade, labelled UF by default and prefilled from the form', async () => {
    form(answering(two), isPhone);
    await open();
    expect(input(step().stateCode).value).toBe('SP');
    expect(screen.getByLabelText(DEFAULT_STATE)).toBe(input(step().stateCode));
    expect(input(step().stateCode).maxLength).toBe(2);
  });

  it('opens with an empty UF when the form has none', async () => {
    form(answering(two), isPhone, { initial: NO_STATE });
    await open();
    expect(input(step().stateCode).value).toBe('');
    expect(input(step().town).value).toBe('São Paulo');
    expect(hint()).toBeNull();
  });

  it('sends the step’s Cidade and UF, not the form’s', async () => {
    const search = answering(two);
    form(search, isPhone, { initial: NO_STATE });
    await open();
    fireEvent.change(input(step().town), { target: { value: 'Campinas' } });
    fireEvent.change(input(step().stateCode), { target: { value: 'sp' } });
    await ask();
    expect(search).toHaveBeenLastCalledWith({ street: 'Avenida Paulista', city: 'Campinas', state: 'SP' });
    expect(hint()).toBeNull();
  });

  it('searches the street alone with a town and no UF, and says under the UF why', async () => {
    const search = answering(two);
    form(search, isPhone, { initial: NO_STATE });
    await open();
    expect(hint()).toBeNull();
    await ask();
    expect(search).toHaveBeenLastCalledWith({ street: 'Avenida Paulista' });
    expect(hint()).toBe(DEFAULT_STATE_NEEDED);
    expect(input(step().stateCode).getAttribute('aria-describedby')).toContain(step().stateNeeded);
    expect(screen.getAllByTestId(block().candidates)).toHaveLength(1);
  });

  it('drops the hint once the UF is typed, and the next search carries the town', async () => {
    const search = answering(two);
    form(search, isPhone, { initial: NO_STATE });
    await open();
    await ask();
    expect(hint()).toBe(DEFAULT_STATE_NEEDED);
    fireEvent.change(input(step().stateCode), { target: { value: 'SP' } });
    await flush();
    expect(hint()).toBeNull();
    await enterOn(step().stateCode);
    expect(search).toHaveBeenLastCalledWith({ street: 'Avenida Paulista', city: 'São Paulo', state: 'SP' });
  });

  it('shows no hint for a search with neither town nor UF', async () => {
    const search = answering(two);
    form(search, isPhone, { initial: { ...NO_STATE, city: '' } });
    await open();
    await ask();
    expect(search).toHaveBeenLastCalledWith({ street: 'Avenida Paulista' });
    expect(hint()).toBeNull();
  });

  it('runs Buscar on Enter in the UF too', async () => {
    const search = answering(two);
    form(search, isPhone);
    await open();
    await enterOn(step().stateCode);
    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenLastCalledWith({ street: 'Rua Sete', city: 'São Paulo', state: 'SP' });
  });

  it('fills the form’s UF from the pick', async () => {
    const answer = found([{ ...candidate('01310100', 'Avenida Paulista'), city: 'São Paulo', state: 'SP' }]);
    form(answering(answer), isPhone, { initial: NO_STATE });
    await open();
    fireEvent.change(input(step().stateCode), { target: { value: 'SP' } });
    await ask();
    expect(value('postal-code')).toBe('01310-100');
    expect(value('state')).toBe('SP');
  });

  it('fills the form’s UF from the step when the pick has none', async () => {
    const answer = found([{ ...candidate('01310100', 'Avenida Paulista'), state: null }]);
    form(answering(answer), isPhone, { initial: NO_STATE });
    await open();
    fireEvent.change(input(step().stateCode), { target: { value: 'sp' } });
    await ask();
    expect(value('postal-code')).toBe('01310-100');
    expect(value('state')).toBe('SP');
  });

  it.each(['s', 'xx'])('treats a UF the country refuses (%s) as none: the street alone, and the hint', async (typed) => {
    const search = answering(two);
    const report = vi.fn();
    form(search, isPhone, { initial: NO_STATE, report });
    await open();
    fireEvent.change(input(step().stateCode), { target: { value: typed } });
    await ask();
    expect(search).toHaveBeenLastCalledWith({ street: 'Avenida Paulista' });
    expect(hint()).toBe(DEFAULT_STATE_NEEDED);
    expect(report).not.toHaveBeenCalled();
    expect(screen.getAllByTestId(block().candidates)).toHaveLength(1);
  });

  it('lists a single answer, never takes it, when the typed town was left out', async () => {
    const elsewhere = { ...candidate('30140071', 'Avenida Paulista'), city: 'Belo Horizonte', state: 'MG' };
    const search = answering(found([elsewhere]));
    form(search, isPhone, { initial: NO_STATE });
    await open();
    await ask();
    expect(search).toHaveBeenLastCalledWith({ street: 'Avenida Paulista' });
    expect(screen.getByTestId(step().step)).toBeTruthy();
    expect(hint()).toBe(DEFAULT_STATE_NEEDED);
    expect(screen.getAllByTestId(block().candidates)).toHaveLength(1);
    expect(value('postal-code')).toBe('');
    expect(value('city')).toBe('São Paulo');
    expect(value('state')).toBe('');
  });

  it('still takes a single answer by itself when no town was typed', async () => {
    const search = answering(found([candidate('01310100', 'Avenida Paulista')]));
    form(search, isPhone, { initial: { ...NO_STATE, city: '' } });
    await open();
    expect(screen.getByTestId(step().step)).toBeTruthy();
    await ask();
    expect(search).toHaveBeenLastCalledWith({ street: 'Avenida Paulista' });
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- waitFor hangs under vitest fake timers; the unmount is synchronous after flush().
    expect(screen.queryByTestId(step().step)).toBeNull();
    expect(value('postal-code')).toBe('01310-100');
  });

  it('takes the host’s words for the label and the hint', async () => {
    const words = { ...WORDS, state: 'Estado', stateNeeded: 'Diga o estado.' };
    form(answering(two), isPhone, { initial: NO_STATE, words });
    await open();
    expect(screen.getByLabelText('Estado')).toBe(input(step().stateCode));
    await ask();
    expect(hint()).toBe('Diga o estado.');
  });
});

describe('the UF words in the configuration', () => {
  const base: PostalCodeConfig = {
    country: 'BR',
    lookup: async () => ({ status: 'notFound' }),
    words: WORDS_LOOKUP,
    testIdPrefix: PREFIX,
    searchByStreet: answering(two),
    report: vi.fn(),
    streetSearch: 'onRequest',
  };

  it('needs neither word: a host with the earlier words still resolves', () => {
    expect(resolvePostalCodeConfig({ ...base, staffWords: WORDS }).streetSearch).toBe('onRequest');
  });

  it.each([
    ['state', { state: ' ' }, /config\.staffWords\.state must be a non-blank string when given/],
    ['stateNeeded', { stateNeeded: '' }, /config\.staffWords\.stateNeeded must be a non-blank string when given/],
  ])('refuses a blank %s', (_key, extra, message) => {
    expect(() => resolvePostalCodeConfig({ ...base, staffWords: { ...WORDS, ...extra } })).toThrow(message);
  });
});

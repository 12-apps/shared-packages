// @vitest-environment jsdom
/**
 * The CEP doubt, live (FUT-7349, ported from the product's cep-check suite):
 * a street typed beside a code that names another street raises an amber
 * warning with "find this street's code" and "erase the code"; nothing is
 * changed for the person until they answer, and nothing is asked of a code
 * that is not complete. A failed search says so, is reported once, and keeps
 * the doubt (FUT-7206).
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PostalCodeCandidate, StreetSearchResult } from '../../core/types';
import type { PostalCodeReport } from '../config';
import { postalCodeCheckTestIds } from '../postal-code-check';
import { CHECK_WORDS, CheckHost, PAULISTA, RETYPED, lookupPaulista } from './check-harness';
import { PREFIX, type, value } from './harness';
import { STAFF, candidate, deferred, flush, settle, type Search } from './staff-harness';

const ids = () => postalCodeCheckTestIds(PREFIX);
const text = (id: string): string | null => screen.queryByTestId(id)?.textContent ?? null;
const cep = (): string | null => text('cep');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** The other street's candidates, as the old suite built them. */
const dom = (postalCode: string, stretch: string | null = null, street = 'Rua Dom Pedro II'): PostalCodeCandidate => ({
  ...candidate(postalCode, street, stretch),
  neighborhood: 'Centro',
  city: 'Guarulhos',
});
const guarulhos = (candidates: PostalCodeCandidate[]): StreetSearchResult => ({ status: 'found', candidates, city: 'Guarulhos', state: 'SP' });
/** A provider's refusal, as the search answers it. */
const refusal = (reason: Extract<StreetSearchResult, { status: 'failed' }>['reason']): StreetSearchResult => ({ status: 'failed', reason, city: null, state: null });
const answering = (answer: StreetSearchResult): Search => vi.fn(async () => answer);

async function raise(search: Search = answering(guarulhos([])), report?: PostalCodeReport): Promise<void> {
  render(<CheckHost initial={RETYPED} search={search} {...(report ? { report } : {})} />);
  await settle();
  expect(screen.getByTestId(ids().doubt)).toBeTruthy();
}

const press = async (id: string): Promise<void> => {
  fireEvent.click(screen.getByTestId(id));
  await flush();
};

describe('whether a code still fits the street typed', () => {
  it('raises the warning, naming the code’s own street and town, and changes nothing', async () => {
    await raise();
    expect(text(ids().doubt)).toContain(CHECK_WORDS.mismatch('01310-100', 'Avenida Paulista', 'São Paulo/SP'));
    expect(cep()).toBe('01310-100');
  });

  it('raises nothing for a code that fits the street', async () => {
    const lookup = lookupPaulista();
    render(<CheckHost initial={{ ...RETYPED, street: 'Av. Paulista', city: 'São Paulo' }} lookup={lookup} />);
    await settle();
    expect(lookup).toHaveBeenCalledWith('01310100');
    expect(screen.queryAllByTestId(ids().doubt)).toHaveLength(0);
  });

  it('raises nothing for a street of another kind with the same name (the owner, 2026-11-14)', async () => {
    const lookup = vi.fn(async () => ({ status: 'found', address: { ...PAULISTA, street: 'Travessa Dom Pedro II', city: 'Guarulhos' } }) as const);
    render(<CheckHost initial={RETYPED} lookup={lookup} />);
    await settle();
    expect(lookup).toHaveBeenCalled();
    expect(screen.queryAllByTestId(ids().doubt)).toHaveLength(0);
  });

  it('asks nothing before a street or bairro was typed on the door', async () => {
    const lookup = lookupPaulista();
    render(<CheckHost initial={RETYPED} armed={false} lookup={lookup} />);
    await settle();
    expect(lookup).not.toHaveBeenCalled();
    expect(screen.getByTestId('pending').textContent).toBe('false');
  });

  it.each([
    ['an empty code', ''],
    ['a code still being typed', '01310-1'],
  ])('asks nothing, and clears nothing, for %s', async (_case, postalCode) => {
    const lookup = lookupPaulista();
    render(<CheckHost initial={{ ...RETYPED, postalCode }} lookup={lookup} />);
    await settle();
    expect(lookup).not.toHaveBeenCalled();
    expect(cep()).toBe(postalCode);
    expect(screen.queryAllByTestId(ids().doubt)).toHaveLength(0);
  });

  it('answers a lookup that throws as no doubt', async () => {
    render(<CheckHost initial={RETYPED} lookup={vi.fn(async () => Promise.reject(new Error('offline')))} />);
    expect(screen.getByTestId('pending').textContent).toBe('true');
    await settle();
    expect(screen.getByTestId('pending').textContent).toBe('false');
    expect(screen.queryAllByTestId(ids().doubt)).toHaveLength(0);
  });

  it('draws nothing and asks nothing without the doubt', async () => {
    const lookup = lookupPaulista();
    const search = answering(guarulhos([]));
    render(<CheckHost initial={RETYPED} lookup={lookup} search={search} withDoubt={false} />);
    await settle();
    expect(screen.queryAllByTestId(ids().doubt)).toHaveLength(0);
    expect(search).not.toHaveBeenCalled();
  });

  it('is pending from the street’s last keystroke until the lookup answers', async () => {
    const asked: ((value: { status: 'found'; address: PostalAddressLike }) => void)[] = [];
    type PostalAddressLike = typeof PAULISTA;
    const lookup = vi.fn(() => new Promise<{ status: 'found'; address: PostalAddressLike }>((resolve) => void asked.push(resolve)));
    render(<CheckHost initial={{ ...RETYPED, street: 'Avenida Paulista', city: 'São Paulo' }} lookup={lookup} />);
    expect(screen.getByTestId('pending').textContent).toBe('true');
    await act(async () => {
      vi.advanceTimersByTime(600);
    });
    await act(async () => asked.at(-1)?.({ status: 'found', address: PAULISTA }));
    expect(screen.getByTestId('pending').textContent).toBe('false');

    await act(async () => {
      type('street', 'Rua Dom Pedro II');
    });
    expect(screen.getByTestId('pending').textContent).toBe('true');
    await act(async () => {
      vi.advanceTimersByTime(599);
    });
    expect(lookup).toHaveBeenCalledTimes(1);
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(lookup).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('pending').textContent).toBe('true');
    await act(async () => asked.at(-1)?.({ status: 'found', address: PAULISTA }));
    expect(screen.getByTestId('pending').textContent).toBe('false');
    expect(screen.getByTestId(ids().doubt)).toBeTruthy();
  });
});

describe('the warning’s two answers', () => {
  it('takes the street’s one code, and the doubt goes', async () => {
    const search = answering(guarulhos([dom('07010000')]));
    const own = { ...PAULISTA, postalCode: '07010000', street: 'Rua Dom Pedro II', neighborhood: 'Centro', city: 'Guarulhos' };
    const lookup = vi.fn(async (code: string) => ({ status: 'found', address: code === '07010000' ? own : PAULISTA }) as const);
    render(<CheckHost initial={RETYPED} lookup={lookup} search={search} />);
    await settle();
    await press(ids().find);
    await settle();
    expect(cep()).toBe('07010-000');
    expect(search).toHaveBeenCalledWith({ street: 'Rua Dom Pedro II', city: 'Guarulhos', state: 'SP' });
    expect(screen.queryAllByTestId(ids().doubt)).toHaveLength(0);
  });

  it.each([
    ['a street the typed one is only the tail of', dom('07010000', null, 'Rua Bispo Dom Pedro II')],
    ['the street in another bairro', { ...dom('07010000'), neighborhood: 'Vila Jacuí' }],
  ])('lists, and never takes, a lone code of %s', async (_case, lone) => {
    await raise(answering(guarulhos([lone])));
    await press(ids().find);
    expect(screen.getByTestId(ids().pick('07010000'))).toBeTruthy();
    expect(cep()).toBe('01310-100');
  });

  it('asks the store’s town when no town is typed, and takes the town the code names', async () => {
    const search = answering(guarulhos([dom('07010000')]));
    render(<CheckHost initial={{ ...RETYPED, city: '', state: '' }} search={search} />);
    await settle();
    await press(ids().find);
    expect(search).toHaveBeenCalledWith({ street: 'Rua Dom Pedro II' });
    expect(value('city')).toBe('Guarulhos');
  });

  it('lists several codes one line each, and takes the one picked', async () => {
    await raise(answering(guarulhos([dom('07010000', 'até 300'), dom('07010100', 'de 302 ao fim')])));
    await press(ids().find);
    expect(screen.getByTestId(ids().pick('07010100')).textContent).toContain('07010-100 · Rua Dom Pedro II (de 302 ao fim) · Centro · Guarulhos/SP');
    expect(cep()).toBe('01310-100');
    fireEvent.click(screen.getByTestId(ids().pick('07010100')));
    expect(cep()).toBe('07010-100');
  });

  it('says when the street has no code to find, and keeps the code', async () => {
    await raise(answering(guarulhos([])));
    await press(ids().find);
    expect(screen.getByTestId(ids().found('none')).textContent).toBe(CHECK_WORDS.notFound);
    expect(cep()).toBe('01310-100');
    expect(screen.getByTestId(ids().doubt)).toBeTruthy();
  });

  it('takes the picked code’s bairro when it names another one (FUT-7203)', async () => {
    await raise(answering(guarulhos([dom('07010000', 'até 300'), { ...dom('07010100', 'de 302 ao fim'), neighborhood: 'Vila Galvão' }])));
    await press(ids().find);
    fireEvent.click(screen.getByTestId(ids().pick('07010100')));
    expect(cep()).toBe('07010-100');
    expect(text('bairro')).toBe('Vila Galvão');
  });

  it('leaves the typed bairro when the picked candidate names none', async () => {
    await raise(answering(guarulhos([dom('07010000', 'até 300'), { ...dom('07010100', 'de 302 ao fim'), neighborhood: null }])));
    await press(ids().find);
    fireEvent.click(screen.getByTestId(ids().pick('07010100')));
    expect(cep()).toBe('07010-100');
    expect(text('bairro')).toBe('Centro');
  });

  it('says when the searches are spent, and reports nothing (limited)', async () => {
    const report = vi.fn();
    await raise(answering(refusal('limited')), report);
    await press(ids().find);
    expect(text(ids().found('limited'))).toBe(STAFF.limited);
    expect(screen.queryAllByTestId(ids().found('failed'))).toHaveLength(0);
    expect(report).not.toHaveBeenCalled();
  });

  it('erases only the code on "erase the code"', async () => {
    await raise();
    await press(ids().clear);
    expect(cep()).toBe('');
    expect(text('bairro')).toBe('Centro');
    expect(screen.queryAllByTestId(ids().doubt)).toHaveLength(0);
  });

  it('says searching while the search is out, and the button waits', async () => {
    const reply = deferred();
    await raise(vi.fn(() => reply.promise));
    await press(ids().find);
    expect(text(ids().found('searching'))).toBe(STAFF.searching);
    expect((screen.getByTestId(ids().find) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => reply.resolve(guarulhos([])));
    expect(text(ids().found('none'))).toBe(CHECK_WORDS.notFound);
  });
});

describe('one live region (round 1)', () => {
  const liveRegions = (): HTMLElement[] =>
    Array.from(screen.getByTestId(ids().doubt).querySelectorAll<HTMLElement>('[role="status"], [role="alert"], [aria-live]'));

  it.each([
    ['none', answering(guarulhos([]))],
    ['failed', answering(refusal('http'))],
    ['limited', answering(refusal('limited'))],
  ])('answers %s inside the doubt without a live region of its own', async (kind, search) => {
    await raise(search);
    await press(ids().find);
    await settle();
    expect(screen.getAllByTestId(ids().found(kind as 'none'))).toHaveLength(1);
    expect(liveRegions()).toHaveLength(0);
    // The doubt's own Alert is the one live region on the page.
    expect(document.querySelectorAll('[role="status"], [role="alert"], [aria-live]')).toHaveLength(1);
  });

  it('draws every answer line once to the eye, the others hidden from readers', async () => {
    await raise(answering(refusal('http')));
    await press(ids().find);
    await settle();
    const hidden = screen.getByTestId(ids().doubt).querySelectorAll('[aria-hidden="true"]');
    expect(hidden.length).toBeGreaterThan(0);
  });
});

describe('a failed search (FUT-7206)', () => {
  const refused = Object.assign(new Error('refused'), { status: 500 });
  it.each([
    ['a provider outage', vi.fn<Search>(async () => (refusal('http'))), { reason: 'http' }],
    ['a refused search', vi.fn<Search>(async () => Promise.reject(refused)), { reason: 'threw', status: 500 }],
    ['a host answering null', vi.fn<Search>(async () => null as never), { reason: 'malformed' }],
  ])('reads %s as failed, never as nothing found, and reports it once', async (_case, search, context) => {
    const report = vi.fn();
    await raise(search, report);
    await press(ids().find);
    await settle();
    expect(text(ids().found('failed'))).toBe(STAFF.searchFailed);
    expect(screen.queryAllByTestId(ids().found('none'))).toHaveLength(0);
    expect(cep()).toBe('01310-100');
    expect(screen.getByTestId(ids().doubt)).toBeTruthy();
    expect(report).toHaveBeenCalledTimes(1);
    expect(report.mock.calls[0]?.[1]).toEqual({ level: 'error', operation: 'searchByStreet', ...context });
  });

  it('never carries the address in the report', async () => {
    const report = vi.fn();
    await raise(answering(refusal('timeout')), report);
    await press(ids().find);
    const [error, context] = report.mock.calls[0] ?? [];
    expect(JSON.stringify([String(error), context])).not.toMatch(/Dom Pedro|Guarulhos|01310/);
  });

  it('fills nothing and lists nothing', async () => {
    await raise(answering(refusal('network')));
    await press(ids().find);
    expect(screen.queryAllByTestId(ids().candidates)).toHaveLength(0);
    expect(screen.queryAllByTestId(new RegExp(`^${PREFIX}-cep-pick-`))).toHaveLength(0);
    expect(cep()).toBe('01310-100');
  });

  it('goes away once the address changes, and once a code is typed', async () => {
    await raise(answering(refusal('network')));
    await press(ids().find);
    expect(screen.getByTestId(ids().found('failed'))).toBeTruthy();
    type('street', 'Rua Dom Pedro III');
    await settle();
    expect(screen.queryAllByTestId(ids().found('failed'))).toHaveLength(0);

    await press(ids().find);
    expect(screen.getByTestId(ids().found('failed'))).toBeTruthy();
    type('postal-code', '01310-101');
    await settle();
    expect(screen.queryAllByTestId(ids().found('failed'))).toHaveLength(0);
  });

  it('keeps the failure for its own question: asking again reports again', async () => {
    const report = vi.fn();
    await raise(answering(refusal('http')), report);
    await press(ids().find);
    await press(ids().find);
    expect(report).toHaveBeenCalledTimes(2);
  });

  it('keeps "nothing found" as its own line, with its own wording', async () => {
    await raise(answering(guarulhos([])));
    await press(ids().find);
    expect(text(ids().found('none'))).toBe(CHECK_WORDS.notFound);
    expect(text(ids().found('none'))).not.toBe(STAFF.searchFailed);
  });
});

describe('a same-named street of another kind', () => {
  const sameName = () =>
    guarulhos([dom('01015070', 'de 502 ao fim - lado par', 'Parque Dom Pedro II'), dom('07010000'), dom('04407140', null, 'Travessa Dom Pedro II')]);

  it('offers the typed street’s own code first, and the Parque and Travessa apart', async () => {
    await raise(answering(sameName()));
    await press(ids().find);
    const list = screen.getByTestId(ids().candidates);
    const order = Array.from(list.querySelectorAll('[data-testid]')).map((node) => node.getAttribute('data-testid'));
    expect(order).toEqual([ids().pick('07010000'), ids().otherStreets, ids().pick('01015070'), ids().pick('04407140')]);
    expect(text(ids().otherStreets)).toBe(CHECK_WORDS.otherStreets);
    expect(cep()).toBe('01310-100');
  });

  it('takes a Travessa only when picked, and then its name fits: the kind raises no doubt', async () => {
    const travessa = { ...PAULISTA, postalCode: '04407140', street: 'Travessa Dom Pedro II', neighborhood: 'Vila Império', city: 'Guarulhos' };
    const lookup = vi.fn(async (code: string) => ({ status: 'found', address: code === '04407140' ? travessa : PAULISTA }) as const);
    render(<CheckHost initial={RETYPED} lookup={lookup} search={answering(sameName())} />);
    await settle();
    await press(ids().find);
    fireEvent.click(screen.getByTestId(ids().pick('04407140')));
    await settle();
    expect(lookup).toHaveBeenCalledWith('04407140');
    expect(cep()).toBe('04407-140');
    expect(screen.queryAllByTestId(ids().doubt)).toHaveLength(0);
  });

  it('takes no lone code of another street by itself: it is listed, under the not-found label', async () => {
    await raise(answering(guarulhos([dom('04407140', null, 'Travessa Dom Pedro II')])));
    await press(ids().find);
    expect(screen.getByTestId(ids().pick('04407140'))).toBeTruthy();
    expect(text(ids().candidates)).toContain(CHECK_WORDS.notFound);
    expect(cep()).toBe('01310-100');
  });
});

describe('the config', () => {
  it('treats a config with no doubtCheck as live', async () => {
    await raise();
    expect(screen.getByTestId(ids().doubt)).toBeTruthy();
    expect(screen.queryAllByTestId(ids().saveDoubt)).toHaveLength(0);
  });
});

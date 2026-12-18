// @vitest-environment jsdom
/**
 * The doubt asked at the host's save (`doubtCheck: "onSave"`, FUT-7349): the
 * form draws nothing while it is filled; the first save with a code of
 * another street is held and the warning shows under the code; the second
 * goes through with the code as typed. Nothing is stored and nothing is
 * reported. Changing the code, street or town, or "no postal code", asks
 * again; a code whose lookup found nothing or failed is never held.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { LookupResult, StreetSearchResult } from '../../core/types';
import { postalCodeCheckTestIds } from '../postal-code-check';
import { CHECK_WORDS, CheckHost, RETYPED, lookupPaulista } from './check-harness';
import { PREFIX, type } from './harness';
import { STAFF, flush, settle } from './staff-harness';

const ids = postalCodeCheckTestIds(PREFIX);
const verdict = (): string => screen.getByTestId('verdict').textContent ?? '';
const warn = (): HTMLElement | null => screen.queryByTestId(ids.saveDoubt);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

async function save(): Promise<void> {
  fireEvent.click(screen.getByTestId('save'));
  await flush();
}

describe('while the form is filled', () => {
  it('draws no warning and asks no lookup for a mismatched code', async () => {
    const lookup = lookupPaulista();
    render(<CheckHost initial={RETYPED} lookup={lookup} mode="onSave" />);
    await settle();
    expect(lookup).not.toHaveBeenCalled();
    expect(screen.queryAllByTestId(ids.doubt)).toHaveLength(0);
    expect(warn()).toBeNull();
    expect(screen.getByTestId('pending').textContent).toBe('false');
  });
});

describe('the first save, then the second', () => {
  it('holds the first, naming the code and its street, and lets the second through as typed', async () => {
    const saved = vi.fn();
    const report = vi.fn();
    const lookup = lookupPaulista();
    render(<CheckHost initial={RETYPED} lookup={lookup} mode="onSave" saved={saved} report={report} />);

    await save();
    expect(verdict()).toBe('hold');
    expect(saved).not.toHaveBeenCalled();
    expect(warn()?.textContent).toBe(CHECK_WORDS.saveDoubt('01310-100', 'Avenida Paulista'));
    // No answers on the held save, no error alert.
    expect(screen.queryAllByTestId(ids.find)).toHaveLength(0);
    expect(screen.queryAllByTestId(ids.clear)).toHaveLength(0);
    expect(screen.queryAllByTestId(ids.doubt)).toHaveLength(0);
    expect(screen.queryAllByRole('alert')).toHaveLength(0);

    await save();
    expect(verdict()).toBe('go');
    expect(saved).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('cep').textContent).toBe('01310-100');
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(report).not.toHaveBeenCalled();
  });

  it('asks nothing of a street search, and stores nothing', async () => {
    const search = vi.fn();
    render(<CheckHost initial={RETYPED} mode="onSave" search={search} />);
    await save();
    await save();
    expect(search).not.toHaveBeenCalled();
  });

  it('lets a code that fits the street through at once', async () => {
    const saved = vi.fn();
    render(<CheckHost initial={{ ...RETYPED, street: 'Av. Paulista', city: 'São Paulo' }} mode="onSave" saved={saved} />);
    await save();
    expect(verdict()).toBe('go');
    expect(saved).toHaveBeenCalledTimes(1);
    expect(warn()).toBeNull();
  });

  it('lets a save with no code, or a code not whole, through without asking', async () => {
    const lookup = lookupPaulista();
    render(<CheckHost initial={{ ...RETYPED, postalCode: '01310-1' }} lookup={lookup} mode="onSave" />);
    await save();
    expect(verdict()).toBe('go');
    expect(lookup).not.toHaveBeenCalled();
  });

  it('lets a door not armed through without asking', async () => {
    const lookup = lookupPaulista();
    render(<CheckHost initial={RETYPED} lookup={lookup} mode="onSave" armed={false} />);
    await save();
    expect(verdict()).toBe('go');
    expect(lookup).not.toHaveBeenCalled();
  });
});

describe('asking again', () => {
  const held = async (): Promise<void> => {
    render(<CheckHost initial={RETYPED} mode="onSave" />);
    await save();
    expect(verdict()).toBe('hold');
    expect(warn()).not.toBeNull();
  };

  it.each([
    ['the code', () => type('postal-code', '01310-101')],
    ['the street', () => type('street', 'Rua Dom Pedro III')],
    ['the town', () => type('city', 'Osasco')],
    ['the state', () => type('state', 'RJ')],
  ])('clears the warning when %s changes, and the next save asks again', async (_what, change) => {
    await held();
    act(change);
    expect(warn()).toBeNull();
    await save();
    // A code that changed to another one the lookup still places elsewhere is held again.
    expect(verdict()).toBe('hold');
    expect(warn()).not.toBeNull();
  });

  it('clears the warning on "no postal code", and the next save asks again with the code back', async () => {
    await held();
    fireEvent.click(screen.getByTestId('tick'));
    expect(warn()).toBeNull();
    await save();
    expect(verdict()).toBe('go');
    fireEvent.click(screen.getByTestId('tick'));
    await save();
    expect(verdict()).toBe('hold');
  });
});

describe('a code that was never held', () => {
  it.each<[string, () => Promise<LookupResult>]>([
    ['found nothing', async () => ({ status: 'notFound' })],
    ['failed', async () => ({ status: 'failed' }) as LookupResult],
    ['threw', async () => Promise.reject(new Error('offline'))],
  ])('goes through when its lookup %s', async (_what, lookup) => {
    const saved = vi.fn();
    render(<CheckHost initial={RETYPED} lookup={vi.fn(lookup)} mode="onSave" saved={saved} />);
    await save();
    expect(verdict()).toBe('go');
    expect(saved).toHaveBeenCalledTimes(1);
    expect(warn()).toBeNull();
  });
});

describe('without the doubt', () => {
  it('draws no warning', async () => {
    render(<CheckHost initial={RETYPED} mode="onSave" withDoubt={false} />);
    await save();
    expect(warn()).toBeNull();
  });
});

describe('the required block with the doubt on', () => {
  it('shows the configured failure line in place of the help, beside the doubt', async () => {
    const search = vi.fn(async (): Promise<StreetSearchResult> => ({ status: 'failed', reason: 'http', city: null, state: null }));
    render(<CheckHost initial={{ ...RETYPED, postalCode: '' }} search={search} withField />);
    await settle();
    const line = screen.getByTestId(`${PREFIX}-cep-line`);
    expect(line.textContent).toBe(STAFF.searchFailed);
    expect(line.textContent).not.toBe(STAFF.help);
  });

  it('shows the limited line, not the failure line, on a limited search', async () => {
    const search = vi.fn(async (): Promise<StreetSearchResult> => ({ status: 'failed', reason: 'limited', city: null, state: null }));
    render(<CheckHost initial={{ ...RETYPED, postalCode: '' }} search={search} withField />);
    await settle();
    expect(screen.getByTestId(`${PREFIX}-cep-line`).textContent).toBe(STAFF.limited);
  });
});

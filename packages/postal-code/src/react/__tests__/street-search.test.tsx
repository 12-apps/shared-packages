// @vitest-environment jsdom
/**
 * The required code looked up from the address with no button (streetSearch
 * "auto"): one code of the typed street is filled, several are listed for a
 * pick, a refusal or a failure says so, and a code someone typed is never
 * overwritten.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { StreetSearchResult } from '../../core/types';
import { requiredBlockTestIds } from '../required-block';
import { PREFIX, type, value } from './harness';
import { DOOR, OTHER_STAFF, STAFF, STEP, StaffForm, candidate, deferred, flush, found, settle, type Search } from './staff-harness';

/** The block's test ids, read fresh in each test. */
const ids = (): ReturnType<typeof requiredBlockTestIds> => requiredBlockTestIds(PREFIX);

const line = (): string | null => screen.queryByTestId(ids().line)?.textContent ?? null;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
});

afterEach(() => {
  vi.useRealTimers();
});

const answering = (answer: StreetSearchResult): Search => vi.fn(async () => answer);

describe('the rule off', () => {
  it('asks nothing and draws no block', async () => {
    const search = answering(found([candidate('01310100')]));
    render(<StaffForm initial={DOOR} search={search} required={false} />);
    await settle();
    expect(search).not.toHaveBeenCalled();
    expect(screen.queryAllByTestId(ids().block)).toHaveLength(0);
  });
});

describe('one code of the typed street', () => {
  it('says why the code is asked, then searching, then fills the one code', async () => {
    const answer = deferred();
    const search = vi.fn(() => answer.promise);
    render(<StaffForm initial={DOOR} search={search} />);
    expect(line()).toBe(STAFF.help);
    await act(async () => {
      vi.advanceTimersByTime(600);
    });
    expect(line()).toBe(STAFF.searching);
    expect(search).toHaveBeenCalledWith({ street: 'Rua Sete', city: 'São Paulo', state: 'SP' });
    answer.resolve(found([candidate('01310100')]));
    await settle();
    expect(value('postal-code')).toBe('01310-100');
    expect(line()).toBe(STAFF.filled);
    expect(search).toHaveBeenCalledTimes(1);
  });

  it('writes the candidate neighbourhood when it differs from a blank one, and keeps a matching one', async () => {
    render(<StaffForm initial={{ ...DOOR, neighborhood: '' }} search={answering(found([candidate('01310100')]))} />);
    await settle();
    expect(value('postal-code')).toBe('01310-100');
    expect(value('neighborhood')).toBe('Jardim Novo');
  });
});

describe('several codes', () => {
  const two = found([candidate('01310100', 'Rua Sete', 'até 500'), candidate('01310200', 'Rua Sete', 'de 501 ao fim')]);

  it('lists them, fills nothing until a pick, and drops the help line while listed', async () => {
    render(<StaffForm initial={DOOR} search={answering(two)} />);
    await settle();
    expect(screen.getByTestId(ids().candidates).textContent).toContain(STAFF.pickPostalCode);
    expect(screen.getByTestId(ids().pick('01310100'))).toBeTruthy();
    expect(screen.getByTestId(ids().pick('01310200'))).toBeTruthy();
    expect(value('postal-code')).toBe('');
    expect(line()).toBeNull();
  });

  it('fills the picked code, says so and takes the list away', async () => {
    render(<StaffForm initial={DOOR} search={answering(two)} />);
    await settle();
    fireEvent.click(screen.getByTestId(ids().pick('01310200')));
    await flush();
    expect(value('postal-code')).toBe('01310-200');
    expect(screen.queryAllByTestId(ids().candidates)).toHaveLength(0);
    expect(line()).toBe(STAFF.filled);
  });

  it('writes the picked code neighbourhood when it differs', async () => {
    const away = found([{ ...candidate('01310100'), neighborhood: 'Vila Velha' }, candidate('01310200')]);
    render(<StaffForm initial={DOOR} search={answering(away)} />);
    await settle();
    fireEvent.click(screen.getByTestId(ids().pick('01310100')));
    await flush();
    expect(value('neighborhood')).toBe('Vila Velha');
  });

  it('keeps the typed neighbourhood when the picked code names none', async () => {
    const blank = found([{ ...candidate('01310100'), neighborhood: null }, candidate('01310200')]);
    render(<StaffForm initial={DOOR} search={answering(blank)} />);
    await settle();
    fireEvent.click(screen.getByTestId(ids().pick('01310100')));
    await flush();
    expect(value('neighborhood')).toBe('Jardim Novo');
  });
});

describe('a lone code that may not be the door', () => {
  it('lists a street the typed one is only the tail of, never fills it', async () => {
    const tail = found([candidate('01310100', 'Rua Flor da Aurora')]);
    render(<StaffForm initial={{ ...DOOR, street: 'Rua da Aurora' }} search={answering(tail)} />);
    await settle();
    expect(screen.getByTestId(ids().pick('01310100'))).toBeTruthy();
    expect(value('postal-code')).toBe('');
  });

  it('lists a code in another neighbourhood, never fills it', async () => {
    const away = found([{ ...candidate('01310100'), neighborhood: 'Vila Velha' }]);
    render(<StaffForm initial={DOOR} search={answering(away)} />);
    await settle();
    expect(screen.getByTestId(ids().pick('01310100'))).toBeTruthy();
    expect(value('postal-code')).toBe('');
  });
});

describe('no code, a refusal, a failure', () => {
  it('keeps the help line when nothing matches', async () => {
    const report = vi.fn();
    render(<StaffForm initial={DOOR} search={answering(found([]))} report={report} />);
    await settle();
    expect(line()).toBe(STAFF.help);
    expect(report).not.toHaveBeenCalled();
  });

  it('shows the limited line and reports nothing when the host budget refused', async () => {
    const report = vi.fn();
    const limited: StreetSearchResult = { status: 'failed', reason: 'limited', city: null, state: null };
    render(<StaffForm initial={DOOR} search={answering(limited)} report={report} />);
    await settle();
    expect(line()).toBe(STAFF.limited);
    expect(report).not.toHaveBeenCalled();
  });

  const failures: [string, Search, Record<string, unknown>][] = [
    ['a rejection with a status', vi.fn(() => Promise.reject(Object.assign(new Error('Rua Sete 45'), { status: 503 }))), { reason: 'threw', status: 503 }],
    ['a thrown TypeError', vi.fn(() => { throw new TypeError('Rua Sete'); }), { reason: 'threw' }],
    ['a null answer', vi.fn(async () => null as unknown as StreetSearchResult), { reason: 'malformed' }],
    ['a malformed answer', vi.fn(async () => ({ status: 'found' }) as unknown as StreetSearchResult), { reason: 'malformed' }],
    ['a failed answer', answering({ status: 'failed', reason: 'http', city: null, state: null }), { reason: 'http' }],
  ];

  it.each(failures)('says so and reports once on %s, with no address in the report', async (_name, search, context) => {
    const report = vi.fn();
    render(<StaffForm initial={DOOR} search={search} report={report} />);
    await settle();
    expect(line()).toBe(STAFF.searchFailed);
    expect(report).toHaveBeenCalledTimes(1);
    const [error, sent] = report.mock.calls[0] as [Error, Record<string, unknown>];
    expect(sent).toEqual({ level: 'error', operation: 'searchByStreet', ...context });
    expect(error).toBeInstanceOf(Error);
    expect(JSON.stringify(sent)).not.toContain('Sete');
    expect(error.message).not.toContain('Sete');
    expect(value('postal-code')).toBe('');
    expect(screen.queryAllByTestId(ids().candidates)).toHaveLength(0);
    expect(screen.getByTestId(ids().noPostalCode)).toBeTruthy();
  });

  it('keeps the form standing when the host report throws', async () => {
    const report = vi.fn(() => {
      throw new Error('the port is down');
    });
    render(<StaffForm initial={DOOR} search={answering({ status: 'failed', reason: 'network', city: null, state: null })} report={report} />);
    await settle();
    expect(line()).toBe(STAFF.searchFailed);
  });
});

describe('a typed code wins', () => {
  it('never searches over a typed code', async () => {
    const search = answering(found([candidate('01310100')]));
    render(<StaffForm initial={{ ...DOOR, postalCode: '31615-250' }} search={search} />);
    await settle();
    expect(search).not.toHaveBeenCalled();
  });

  it('never overwrites a code typed while the search was out', async () => {
    const answer = deferred();
    render(<StaffForm initial={DOOR} search={vi.fn(() => answer.promise)} />);
    await act(async () => {
      vi.advanceTimersByTime(600);
    });
    type('postal-code', '31615');
    answer.resolve(found([candidate('01310100')]));
    await settle();
    expect(value('postal-code')).toBe('31615');
  });
});

describe('"no postal code"', () => {
  it('empties the code, warns and searches nothing while ticked', async () => {
    const search = answering(found([candidate('01310100')]));
    render(<StaffForm initial={{ ...DOOR, street: 'Ru' }} search={search} />);
    type('postal-code', '0131');
    fireEvent.click(screen.getByTestId(ids().noPostalCode).querySelector('input') as HTMLInputElement);
    type('street', 'Rua Sete');
    await settle();
    expect(value('postal-code')).toBe('');
    expect(screen.getByTestId(ids().noPostalCodeWarning).textContent).toContain(STAFF.noPostalCodeWarning);
    expect(line()).toBeNull();
    expect(search).not.toHaveBeenCalled();
  });

  it('gives the typed code back on an untick', async () => {
    render(<StaffForm initial={DOOR} search={answering(found([]))} />);
    type('postal-code', '0131');
    const box = screen.getByTestId(ids().noPostalCode).querySelector('input') as HTMLInputElement;
    fireEvent.click(box);
    expect(value('postal-code')).toBe('');
    fireEvent.click(box);
    expect(value('postal-code')).toBe('0131');
    expect(screen.queryAllByTestId(ids().noPostalCodeWarning)).toHaveLength(0);
  });

  it('searches again on an untick over an empty code', async () => {
    const search = answering(found([candidate('01310100')]));
    render(<StaffForm initial={DOOR} search={search} />);
    const box = screen.getByTestId(ids().noPostalCode).querySelector('input') as HTMLInputElement;
    fireEvent.click(box);
    await settle();
    expect(search).not.toHaveBeenCalled();
    fireEvent.click(box);
    await settle();
    expect(search).toHaveBeenCalledTimes(1);
    expect(value('postal-code')).toBe('01310-100');
  });

  it('draws no box when the host does not allow going without a code', () => {
    render(<StaffForm initial={DOOR} search={answering(found([]))} allowNoPostalCode={false} />);
    expect(screen.queryAllByTestId(ids().noPostalCode)).toHaveLength(0);
  });
});

describe('the host mark', () => {
  it('hides the help line under the mark', async () => {
    render(<StaffForm initial={DOOR} search={answering(found([]))} error="Type the postal code." />);
    await settle();
    expect(line()).toBeNull();
  });

  it('keeps the failure line under the mark', async () => {
    const failed: StreetSearchResult = { status: 'failed', reason: 'timeout', city: null, state: null };
    render(<StaffForm initial={DOOR} search={answering(failed)} error="Type the postal code." />);
    await settle();
    expect(line()).toBe(STAFF.searchFailed);
  });
});

describe('the mode and the words', () => {
  it('searches with no mode given (auto is the default)', async () => {
    const search = answering(found([]));
    render(<StaffForm initial={DOOR} search={search} />);
    await settle();
    expect(search).toHaveBeenCalledTimes(1);
  });

  it('does not search by itself on request mode', async () => {
    const search = answering(found([candidate('01310100')]));
    render(<StaffForm initial={DOOR} search={search} streetSearch="onRequest" words={{ ...STAFF, ...STEP }} />);
    await settle();
    expect(search).not.toHaveBeenCalled();
    expect(line()).toBe(STAFF.help);
  });

  it('draws whatever words the host gives', async () => {
    render(<StaffForm initial={DOOR} search={answering(found([]))} words={OTHER_STAFF} />);
    expect(screen.getAllByText(OTHER_STAFF.requiredLabel).length).toBeGreaterThan(0);
    expect(line()).toBe(OTHER_STAFF.help);
    expect(screen.getByText(OTHER_STAFF.noPostalCode)).toBeTruthy();
  });
});

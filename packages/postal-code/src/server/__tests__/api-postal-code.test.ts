import { describe, expect, it, vi } from 'vitest';

import { createMemoryPostalCodeCache } from '../../core/cache';
import type { FetchPort, FetchResponse, PostalCodeProvider } from '../../core/types';
import { createApiPostalCode, type ApiPostalCodeConfig } from '../index';

/**
 * Each case builds its own lookup (and so its own cache): nothing is shared
 * between cases, so a cached answer never stands in for a provider call.
 */

const USER_AGENT = 'HostApp/1.0 (+https://host.test/contact)';

const brasilApiBody = (cep: string) => ({
  cep,
  state: 'SP',
  city: 'Sao Paulo',
  neighborhood: 'Bela Vista',
  street: 'Avenida Paulista',
});

const viaCepBody = (cep: string) => ({
  cep,
  logradouro: 'Rua da ViaCEP',
  bairro: 'Centro',
  localidade: 'Campinas',
  uf: 'SP',
});

/** A provider answering 200 with `body`. */
const ok = (body: unknown): FetchResponse => ({ ok: true, status: 200, json: () => Promise.resolve(body) });
/** A provider answering a 5xx. */
const fail = (): FetchResponse => ({ ok: false, status: 500, json: () => Promise.resolve({}) });
/** A provider the network never reaches. */
const BOOM = Symbol('network error');

/** A fetch port with one outcome per call, in order; the last one repeats. */
function stubFetch(...outcomes: (FetchResponse | typeof BOOM)[]) {
  let call = 0;
  return vi.fn<FetchPort>(() => {
    const outcome = outcomes[Math.min(call++, outcomes.length - 1)];
    if (outcome === BOOM || outcome === undefined) return Promise.reject(new TypeError('fetch failed'));
    return Promise.resolve(outcome);
  });
}

/** The host hooks: every call allowed, no fallback town. */
const HOOKS = { allowed: () => true, fallbackTown: () => null };

const lookupWith = (fetch: FetchPort, extra: Partial<ApiPostalCodeConfig> = {}) =>
  createApiPostalCode({ fetch, userAgent: USER_AGENT, country: 'BR', ...HOOKS, ...extra });

describe('createApiPostalCode (the host lookup, ported in meaning)', () => {
  it('resolves through BrasilAPI without touching the fallback', async () => {
    const fetch = stubFetch(ok(brasilApiBody('01310100')));

    expect(await lookupWith(fetch).lookup('01310-100')).toEqual({
      status: 'found',
      address: { postalCode: '01310100', street: 'Avenida Paulista', neighborhood: 'Bela Vista', city: 'Sao Paulo', state: 'SP' },
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]?.[0]).toContain('brasilapi.com.br');
  });

  it('falls back to ViaCEP when the first provider fails', async () => {
    const fetch = stubFetch(fail(), ok(viaCepBody('13010000')));

    const result = await lookupWith(fetch).lookup('13010-000');

    expect(result.status === 'found' && result.address.city).toBe('Campinas');
    expect(result.status === 'found' && result.address.street).toBe('Rua da ViaCEP');
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1]?.[0]).toContain('viacep.com.br');
  });

  it("treats ViaCEP's 200-with-erro body as a miss", async () => {
    const fetch = stubFetch(fail(), ok({ erro: 'true' }));

    expect(await lookupWith(fetch).lookup('99999-999')).toEqual({ status: 'notFound' });
  });

  it('answers failed, not notFound, when every provider comes up empty by failing', async () => {
    const fetch = stubFetch(fail());

    expect(await lookupWith(fetch).lookup('88888-888')).toEqual({ status: 'failed', reason: 'http' });
  });

  it('survives a network error without throwing', async () => {
    const fetch = stubFetch(BOOM);

    expect(await lookupWith(fetch).lookup('77777-777')).toEqual({ status: 'failed', reason: 'network' });
  });

  it('rejects a malformed code before making any request', async () => {
    const fetch = stubFetch(ok(brasilApiBody('01310100')));
    const api = lookupWith(fetch);

    expect(await api.lookup('123')).toEqual({ status: 'notFound' });
    expect(await api.lookup('')).toEqual({ status: 'notFound' });
    expect(await api.isFree('123')).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('drops a state the provider got wrong rather than storing junk', async () => {
    const fetch = stubFetch(ok({ ...brasilApiBody('66666666'), state: 'ZZ' }));

    const result = await lookupWith(fetch).lookup('66666-666');

    expect(result.status === 'found' && result.address.state).toBeNull();
    expect(result.status === 'found' && result.address.city).toBe('Sao Paulo');
  });

  it('serves a repeat lookup from cache, masked or bare', async () => {
    const fetch = stubFetch(ok(brasilApiBody('55555555')));
    const api = lookupWith(fetch);

    const first = await api.lookup('55555-555');
    const second = await api.lookup('55555555');

    expect(second).toEqual(first);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('createApiPostalCode configuration', () => {
  it('sends exactly the host user agent on every provider call', async () => {
    const fetch = stubFetch(fail(), ok(viaCepBody('13010000')));

    await lookupWith(fetch).lookup('13010-000');

    expect(fetch.mock.calls.map(([, init]) => init.headers['User-Agent'])).toEqual([USER_AGENT, USER_AGENT]);
  });

  it('refuses an empty user agent and an unknown country at construction', () => {
    const fetch = stubFetch(fail());

    expect(() => createApiPostalCode({ fetch, userAgent: '  ', country: 'BR', ...HOOKS })).toThrow(TypeError);
    expect(() => createApiPostalCode({ fetch, userAgent: USER_AGENT, country: 'US' as 'BR', ...HOOKS })).toThrow(/unknown country "US"/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('refuses a missing allowed or fallbackTown hook at construction', () => {
    const fetch = stubFetch(fail());
    const base = { fetch, userAgent: USER_AGENT, country: 'BR' as const };

    expect(() => createApiPostalCode({ ...base, fallbackTown: () => null } as unknown as ApiPostalCodeConfig)).toThrow(/`allowed` is required/);
    expect(() => createApiPostalCode({ ...base, allowed: () => true } as unknown as ApiPostalCodeConfig)).toThrow(/`fallbackTown` is required/);
  });

  it('uses the host cache and the host providers when given', async () => {
    const cache = createMemoryPostalCodeCache();
    const only: PostalCodeProvider = { name: 'host', lookup: vi.fn(() => Promise.resolve({ status: 'notFound' as const })) };
    const fetch = stubFetch(ok(brasilApiBody('01310100')));
    const api = lookupWith(fetch, { cache, providers: [only] });

    expect(await api.lookup('01310-100')).toEqual({ status: 'notFound' });
    expect(cache.get('BR:01310100')).toEqual({ status: 'notFound' });
    expect(fetch).not.toHaveBeenCalled();
  });
});

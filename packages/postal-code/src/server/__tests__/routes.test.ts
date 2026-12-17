import { describe, expect, it, vi } from 'vitest';

import type { FetchPort, FetchResponse } from '../../core/types';
import { createApiPostalCode, type ApiPostalCodeConfig, type PostalCodeRequest, type PostalCodeRoute } from '../index';

/**
 * The `http` capability's descriptors, driven with a fake fetch: the wire
 * shape (200 `{ data }`, 422 `{ error, problems }`), the malformed cases, the
 * host's budget hook and its fallback town. Each case builds its own API.
 */

const ok = (body: unknown): FetchResponse => ({ ok: true, status: 200, json: () => Promise.resolve(body) });
const status = (code: number): FetchResponse => ({ ok: false, status: code, json: () => Promise.resolve({}) });

function stubFetch(...outcomes: (FetchResponse | Error)[]) {
  let call = 0;
  return vi.fn<FetchPort>(() => {
    const outcome = outcomes[Math.min(call++, outcomes.length - 1)];
    if (outcome === undefined || outcome instanceof Error) return Promise.reject(outcome ?? new Error('no outcome'));
    return Promise.resolve(outcome);
  });
}

const BRASIL_API_HIT = { cep: '01310100', state: 'SP', city: 'São Paulo', neighborhood: 'Bela Vista', street: 'Avenida Paulista' };
const viaCepRow = (cep: string, street = 'Rua Dom Pedro II') => ({ cep, logradouro: street, complemento: '', bairro: 'Centro', localidade: 'Guarulhos', uf: 'SP' });

function apiWith(fetch: FetchPort, hooks: Partial<Pick<ApiPostalCodeConfig, 'allowed' | 'fallbackTown'>> = {}) {
  const allowed = vi.fn(hooks.allowed ?? (() => true));
  const fallbackTown = vi.fn(hooks.fallbackTown ?? (() => null));
  return { api: createApiPostalCode({ fetch, userAgent: 'HostApp/1.0', country: 'BR', allowed, fallbackTown }), allowed, fallbackTown };
}

function route(routes: readonly PostalCodeRoute[], path: string): PostalCodeRoute {
  const found = routes.find((candidate) => candidate.path === path);
  if (found === undefined) throw new Error(`no route ${path}`);
  return found;
}

const LOOKUP = '/postal-code/:postalCode';
const SEARCH = '/postal-code-search';

const lookupRequest = (postalCode: string | undefined): PostalCodeRequest => ({ actor: { id: 'u1' }, params: { postalCode }, query: {} });
const searchRequest = (query: Record<string, string | undefined>): PostalCodeRequest => ({ actor: { id: 'u1' }, params: {}, query });

describe('the route table', () => {
  it('declares two GET routes, a lookup by code and a search by street', () => {
    const { api } = apiWith(stubFetch(ok([])));

    expect(api.routes.map((candidate) => [candidate.method, candidate.path])).toEqual([
      ['GET', LOOKUP],
      ['GET', SEARCH],
    ]);
  });
});

describe('the lookup route (AC5)', () => {
  it('answers a found code as 200 { data: { status: found, address } }', async () => {
    const { api } = apiWith(stubFetch(ok(BRASIL_API_HIT)));

    expect(await route(api.routes, LOOKUP).handle(lookupRequest('01310-100'))).toEqual({
      status: 200,
      body: {
        data: {
          status: 'found',
          address: { postalCode: '01310100', street: 'Avenida Paulista', neighborhood: 'Bela Vista', city: 'São Paulo', state: 'SP' },
        },
      },
    });
  });

  it('answers a malformed code 200 notFound with no provider call and no budget asked', async () => {
    const fetch = stubFetch(ok(BRASIL_API_HIT));
    const { api, allowed } = apiWith(fetch);

    expect(await route(api.routes, LOOKUP).handle(lookupRequest('123'))).toEqual({ status: 200, body: { data: { status: 'notFound' } } });
    expect(fetch).not.toHaveBeenCalled();
    expect(allowed).not.toHaveBeenCalled();
  });

  it('answers an unknown code 200 notFound', async () => {
    const { api } = apiWith(stubFetch(status(404), ok({ erro: true })));

    expect(await route(api.routes, LOOKUP).handle(lookupRequest('99999-999'))).toEqual({ status: 200, body: { data: { status: 'notFound' } } });
  });

  it('answers a provider failure 200 failed with its reason', async () => {
    const { api } = apiWith(stubFetch(status(500)));

    expect(await route(api.routes, LOOKUP).handle(lookupRequest('88888-888'))).toEqual({
      status: 200,
      body: { data: { status: 'failed', reason: 'http' } },
    });
  });

  it('answers failed limited, asking no provider, when the host budget refuses', async () => {
    const fetch = stubFetch(ok(BRASIL_API_HIT));
    const { api, allowed } = apiWith(fetch, { allowed: () => false });

    expect(await route(api.routes, LOOKUP).handle(lookupRequest('01310-100'))).toEqual({
      status: 200,
      body: { data: { status: 'failed', reason: 'limited' } },
    });
    expect(allowed).toHaveBeenCalledWith(lookupRequest('01310-100'));
    expect(fetch).not.toHaveBeenCalled();
  });

  it('asks the budget only when the answer is not held', async () => {
    const fetch = stubFetch(ok(BRASIL_API_HIT));
    const { api, allowed } = apiWith(fetch);
    const lookup = route(api.routes, LOOKUP);

    await lookup.handle(lookupRequest('01310-100'));
    await lookup.handle(lookupRequest('01310100'));

    expect(allowed).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('refuses a missing code param with 422', async () => {
    const { api } = apiWith(stubFetch(ok(BRASIL_API_HIT)));

    const answer = await route(api.routes, LOOKUP).handle(lookupRequest(undefined));

    expect(answer.status).toBe(422);
    expect(answer.body).toMatchObject({ problems: [{ path: 'postalCode' }] });
  });
});

describe('the search route', () => {
  it('searches the typed town and answers its codes with the searched city and state (AC8)', async () => {
    const fetch = stubFetch(ok([viaCepRow('07010-000')]));
    const { api, fallbackTown } = apiWith(fetch, { fallbackTown: () => ({ city: 'São Paulo', state: 'SP' }) });

    const answer = await route(api.routes, SEARCH).handle(searchRequest({ street: 'Rua Dom Pedro II', city: 'Guarulhos', state: 'sp' }));

    expect(answer).toEqual({
      status: 200,
      body: {
        data: {
          status: 'found',
          candidates: [
            { postalCode: '07010000', street: 'Rua Dom Pedro II', stretch: null, neighborhood: 'Centro', city: 'Guarulhos', state: 'SP' },
          ],
          city: 'Guarulhos',
          state: 'SP',
        },
      },
    });
    expect(fallbackTown).not.toHaveBeenCalled();
  });

  it("searches the host's fallback town when the query does not type both city and state (AC8)", async () => {
    const fetch = stubFetch(ok([]));
    const { api, fallbackTown } = apiWith(fetch, { fallbackTown: () => ({ city: 'Campinas', state: 'SP' }) });
    const search = route(api.routes, SEARCH);

    expect(await search.handle(searchRequest({ street: 'Rua Dom Pedro II' }))).toEqual({
      status: 200,
      body: { data: { status: 'found', candidates: [], city: 'Campinas', state: 'SP' } },
    });
    // A city typed without its state is not a town: the fallback is searched (here, held from the first search).
    expect(await search.handle(searchRequest({ street: 'Rua Dom Pedro II', city: 'Guarulhos' }))).toMatchObject({
      body: { data: { city: 'Campinas', state: 'SP' } },
    });

    expect(fallbackTown).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(['https://viacep.com.br/ws/SP/Campinas/Dom%20Pedro%20II/json/']);
  });

  it('answers a search with no town found with no candidates and a null city and state, asking nothing (AC6)', async () => {
    const fetch = stubFetch(ok([viaCepRow('07010-000')]));
    const { api, allowed } = apiWith(fetch);

    expect(await route(api.routes, SEARCH).handle(searchRequest({ street: 'Rua Dom Pedro II' }))).toEqual({
      status: 200,
      body: { data: { status: 'found', candidates: [], city: null, state: null } },
    });
    expect(fetch).not.toHaveBeenCalled();
    expect(allowed).not.toHaveBeenCalled();
  });

  it.each([
    ['a blank city', { city: '  ', state: 'SP' }],
    ['a blank state', { city: 'Campinas', state: '' }],
  ])('takes a fallback town with %s as no town: null city and state, asking nothing', async (_case, town) => {
    const fetch = stubFetch(ok([viaCepRow('07010-000')]));
    const { api, allowed } = apiWith(fetch, { fallbackTown: () => town });

    expect(await route(api.routes, SEARCH).handle(searchRequest({ street: 'Rua Dom Pedro II' }))).toEqual({
      status: 200,
      body: { data: { status: 'found', candidates: [], city: null, state: null } },
    });
    expect(fetch).not.toHaveBeenCalled();
    expect(allowed).not.toHaveBeenCalled();
  });

  it.each([
    ['a street under three characters', { street: 'Ru' }, 'street'],
    ['a street over 160 characters', { street: 'R'.repeat(161) }, 'street'],
    ['a city under three characters', { street: 'Rua Dom Pedro II', city: 'Já', state: 'SP' }, 'city'],
    ['a city over 80 characters', { street: 'Rua Dom Pedro II', city: 'C'.repeat(81), state: 'SP' }, 'city'],
    ['a state that is not a federative unit', { street: 'Rua Dom Pedro II', city: 'Guarulhos', state: 'ZZ' }, 'state'],
    ['an unknown key', { street: 'Rua Dom Pedro II', page: '2' }, 'page'],
    ['no street', {}, 'street'],
  ])('refuses %s with 422 { error, problems }, asking nothing (AC6)', async (_case, query, path) => {
    const fetch = stubFetch(ok([]));
    const { api, allowed, fallbackTown } = apiWith(fetch);

    const answer = await route(api.routes, SEARCH).handle(searchRequest(query));

    expect(answer.status).toBe(422);
    expect(answer.body).toMatchObject({ error: expect.stringContaining(path), problems: [{ path }] });
    expect(fetch).not.toHaveBeenCalled();
    expect(allowed).not.toHaveBeenCalled();
    expect(fallbackTown).not.toHaveBeenCalled();
  });

  it('answers failed limited with the searched town when the host budget refuses, never another reason (AC7)', async () => {
    const fetch = stubFetch(ok([]));
    const { api } = apiWith(fetch, { allowed: () => Promise.resolve(false) });

    expect(await route(api.routes, SEARCH).handle(searchRequest({ street: 'Rua Dom Pedro II', city: ' Guarulhos ', state: 'sp' }))).toEqual({
      status: 200,
      body: { data: { status: 'failed', reason: 'limited', city: 'Guarulhos', state: 'SP' } },
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("keeps ViaCEP's own rate refusal as limited too", async () => {
    const { api } = apiWith(stubFetch(status(429)));

    expect(await route(api.routes, SEARCH).handle(searchRequest({ street: 'Rua Dom Pedro II', city: 'Guarulhos', state: 'SP' }))).toEqual({
      status: 200,
      body: { data: { status: 'failed', reason: 'limited', city: 'Guarulhos', state: 'SP' } },
    });
  });

  it('answers ViaCEP failing twice as 200 failed, never an empty list (AC1)', async () => {
    const fetch = stubFetch(status(502));
    const { api } = apiWith(fetch);

    expect(await route(api.routes, SEARCH).handle(searchRequest({ street: 'Rua Dom Pedro II', city: 'Guarulhos', state: 'SP' }))).toEqual({
      status: 200,
      body: { data: { status: 'failed', reason: 'http', city: 'Guarulhos', state: 'SP' } },
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('asks the budget only for a search not held, nor for one that cannot be asked', async () => {
    const fetch = stubFetch(ok([viaCepRow('07010-000')]));
    const { api, allowed } = apiWith(fetch);
    const search = route(api.routes, SEARCH);

    await search.handle(searchRequest({ street: 'Rua Dom Pedro II', city: 'Guarulhos', state: 'SP' }));
    await search.handle(searchRequest({ street: 'R. Dom Pedro II', city: 'guarulhos', state: 'SP' }));
    await search.handle(searchRequest({ street: 'Rua X', city: 'Guarulhos', state: 'SP' }));

    expect(allowed).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('lets a budget hook that throws reach the host', async () => {
    const { api } = apiWith(stubFetch(ok([])), {
      allowed: () => {
        throw new Error('budget store down');
      },
    });

    await expect(route(api.routes, SEARCH).handle(searchRequest({ street: 'Rua Dom Pedro II', city: 'Guarulhos', state: 'SP' }))).rejects.toThrow(
      'budget store down',
    );
  });
});

describe('the search helpers on the API (AC9)', () => {
  it('isFree(search) is true for a held search and false otherwise', async () => {
    const { api } = apiWith(stubFetch(ok([viaCepRow('07010-000')])));
    const search = { street: 'Rua Dom Pedro II', city: 'Guarulhos', state: 'SP' };

    expect(await api.isFree(search)).toBe(false);
    expect(await api.searchByStreet(search)).toMatchObject({ status: 'found', city: 'Guarulhos', state: 'SP' });
    expect(await api.isFree(search)).toBe(true);
    expect(await api.isFree({ ...search, street: 'Rua Augusta' })).toBe(false);
  });

  it('exposes the query schema the route guards with, for a host guard', () => {
    const { api } = apiWith(stubFetch(ok([])));

    expect(api.searchQuery.safeParse({ street: 'Rua Dom Pedro II', state: ' rj ' })).toMatchObject({ success: true, data: { state: 'RJ' } });
    expect(api.searchQuery.safeParse({ street: 'Rua Dom Pedro II', extra: 'x' }).success).toBe(false);
  });
});

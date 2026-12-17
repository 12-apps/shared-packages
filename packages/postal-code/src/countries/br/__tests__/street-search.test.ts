import { describe, expect, it, vi } from 'vitest';

import { createMemoryStreetSearchCache, type StreetSearchCache } from '../../../core/cache';
import { createStreetSearchEngine, MAX_CANDIDATES } from '../../../core/street-search';
import { createGetJson } from '../../../core/transport';
import type { FetchPort, FetchResponse, StreetSearch } from '../../../core/types';
import { brazil } from '../index';
import { stretchOf, viaCepStreetSearchProvider } from '../street-search';

/**
 * Street → codes through ViaCEP, ported in meaning from the earlier
 * street-search suite. One change of meaning, from the ticket: a ViaCEP that
 * does not answer is `failed`, never an empty list. Each case builds its own
 * engine, so its own cache.
 */

const row = (cep: string, extra: Record<string, string> = {}) => ({
  cep,
  logradouro: 'Rua Dom Pedro II',
  complemento: '',
  bairro: 'Centro',
  localidade: 'Guarulhos',
  uf: 'SP',
  ...extra,
});

const ok = (body: unknown): FetchResponse => ({ ok: true, status: 200, json: () => Promise.resolve(body) });
const status = (code: number): FetchResponse => ({ ok: false, status: code, json: () => Promise.resolve({}) });

/** A fetch port with one outcome per call, in order; the last one repeats. */
function stubFetch(...outcomes: (FetchResponse | Error)[]) {
  let call = 0;
  return vi.fn<FetchPort>(() => {
    const outcome = outcomes[Math.min(call++, outcomes.length - 1)];
    if (outcome === undefined || outcome instanceof Error) return Promise.reject(outcome ?? new Error('no outcome'));
    return Promise.resolve(outcome);
  });
}

function engineWith(fetch: FetchPort, cache: StreetSearchCache = createMemoryStreetSearchCache()) {
  return createStreetSearchEngine({
    country: brazil,
    provider: brazil.streetSearch,
    cache,
    http: createGetJson(fetch, 'Host/1.0'),
  });
}

const codesOf = (result: Awaited<ReturnType<ReturnType<typeof engineWith>['search']>>) =>
  result.status === 'found' ? result.candidates.map((candidate) => candidate.postalCode) : result;

describe('street search through ViaCEP', () => {
  it("asks ViaCEP by state, city and the street's name without its kind, and lists one code", async () => {
    const fetch = stubFetch(ok([row('07010-000')]));

    const found = await engineWith(fetch).search({ street: 'Rua Dom Pedro II', city: 'Guarulhos', state: 'sp' });

    expect(fetch).toHaveBeenCalledWith('https://viacep.com.br/ws/SP/Guarulhos/Dom%20Pedro%20II/json/', expect.anything());
    expect(found).toEqual({
      status: 'found',
      candidates: [
        { postalCode: '07010000', street: 'Rua Dom Pedro II', stretch: null, neighborhood: 'Centro', city: 'Guarulhos', state: 'SP' },
      ],
      city: 'Guarulhos',
      state: 'SP',
    });
  });

  it('lists every stretch of a long street once, with the stretch each covers', async () => {
    const fetch = stubFetch(
      ok([
        row('01310-100', { logradouro: 'Avenida Paulista', complemento: 'de 1 a 610 - lado par' }),
        row('01310-200', { logradouro: 'Avenida Paulista', complemento: 'de 612 ao fim - lado par' }),
        row('01310-100'),
      ]),
    );

    const found = await engineWith(fetch).search({ street: 'Av. Paulista', city: 'São Paulo', state: 'SP' });

    expect(found.status === 'found' && found.candidates.map((candidate) => [candidate.postalCode, candidate.stretch])).toEqual([
      ['01310100', 'de 1 a 610 - lado par'],
      ['01310200', 'de 612 ao fim - lado par'],
    ]);
  });

  it('answers found with no candidates for a street ViaCEP does not know, and failed for ViaCEP down', async () => {
    expect(await engineWith(stubFetch(ok([]))).search({ street: 'Rua Que Não Existe', city: 'Guarulhos', state: 'SP' })).toEqual({
      status: 'found',
      candidates: [],
      city: 'Guarulhos',
      state: 'SP',
    });
    expect(await engineWith(stubFetch(ok({ erro: true }))).search({ street: 'Rua Erro', city: 'Guarulhos', state: 'SP' })).toMatchObject({
      status: 'found',
      candidates: [],
    });

    expect(await engineWith(stubFetch(new TypeError('ECONNRESET'))).search({ street: 'Rua Fora do Ar', city: 'Guarulhos', state: 'SP' })).toEqual({
      status: 'failed',
      reason: 'network',
      city: 'Guarulhos',
      state: 'SP',
    });
  });

  it('tries once more on a dropped connection, and holds nothing for a search ViaCEP did not answer', async () => {
    const search = { street: 'Rua Instável', city: 'Guarulhos', state: 'SP' };
    const fetch = stubFetch(new TypeError('ECONNRESET'), new TypeError('ECONNRESET'), ok([row('07011-003', { logradouro: 'Rua Instável' })]));
    const engine = engineWith(fetch);

    expect(await engine.search(search)).toMatchObject({ status: 'failed', reason: 'network' });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(await engine.isFree(search)).toBe(false);

    expect(codesOf(await engine.search(search))).toEqual(['07011003']);
  });

  it('answers failed after a 5xx on both tries, and asks again on the next call (AC1)', async () => {
    const search = { street: 'Rua Cinco', city: 'Guarulhos', state: 'SP' };
    const fetch = stubFetch(status(503));
    const engine = engineWith(fetch);

    expect(await engine.search(search)).toEqual({ status: 'failed', reason: 'http', city: 'Guarulhos', state: 'SP' });
    expect(fetch).toHaveBeenCalledTimes(2);
    await engine.search(search);
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it('answers failed for a 404 on both tries and holds nothing, since ViaCEP answers an unknown street 200 []', async () => {
    const search = { street: 'Rua Quatro', city: 'Guarulhos', state: 'SP' };
    const fetch = stubFetch(status(404));
    const engine = engineWith(fetch);

    expect(await engine.search(search)).toEqual({ status: 'failed', reason: 'http', city: 'Guarulhos', state: 'SP' });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(await engine.isFree(search)).toBe(false);
    await engine.search(search);
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it('takes the retry after a 404 when it answers', async () => {
    const fetch = stubFetch(status(404), ok([row('07010-000')]));
    const engine = engineWith(fetch);
    const search = { street: 'Rua Dom Pedro II', city: 'Guarulhos', state: 'SP' };

    expect(codesOf(await engine.search(search))).toEqual(['07010000']);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(await engine.isFree(search)).toBe(true);
  });

  it('takes a retry that answers, and does not retry a rate refusal', async () => {
    const retried = stubFetch(status(500), ok([row('07010-000')]));
    expect(codesOf(await engineWith(retried).search({ street: 'Rua Dom Pedro II', city: 'Guarulhos', state: 'SP' }))).toEqual(['07010000']);

    const limited = stubFetch(status(429));
    expect(await engineWith(limited).search({ street: 'Rua Dom Pedro II', city: 'Guarulhos', state: 'SP' })).toMatchObject({
      status: 'failed',
      reason: 'limited',
    });
    expect(limited).toHaveBeenCalledTimes(1);
  });

  it('asks ViaCEP nothing for a street or town too short to search, or an unknown state', async () => {
    const fetch = stubFetch(ok([row('07010-000')]));
    const engine = engineWith(fetch);

    expect(await engine.search({ street: 'Rua X', city: 'Guarulhos', state: 'SP' })).toEqual({
      status: 'found',
      candidates: [],
      city: 'Guarulhos',
      state: 'SP',
    });
    expect(await engine.search({ street: 'Rua Dom Pedro II', city: 'Já', state: 'SP' })).toMatchObject({ candidates: [] });
    expect(await engine.search({ street: 'Rua Dom Pedro II', city: 'Guarulhos', state: 'ZZ' })).toMatchObject({ candidates: [] });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('is free the second time, however the street is spelt', async () => {
    const fetch = stubFetch(ok([row('07020-000', { logradouro: 'Rua Sete de Setembro' })]));
    const engine = engineWith(fetch);
    const search = { street: 'Rua Sete de Setembro', city: 'Guarulhos', state: 'SP' };

    expect(await engine.isFree(search)).toBe(false);
    await engine.search(search);
    expect(await engine.isFree({ ...search, street: 'R. Sete de Setembro', city: 'guarulhos' })).toBe(true);
    await engine.search({ ...search, street: 'rua sete de setembro' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("lists the typed street's own kind first, the Parque and the Travessa of the same name after it (FUT-4889)", async () => {
    const fetch = stubFetch(
      ok([
        row('01015-070', { logradouro: 'Parque Dom Pedro II', localidade: 'São Paulo' }),
        row('04407-140', { logradouro: 'Travessa Dom Pedro II', localidade: 'São Paulo' }),
        row('01016-000', { logradouro: 'Rua Dom Pedro II', localidade: 'São Paulo' }),
      ]),
    );

    const found = await engineWith(fetch).search({ street: 'Rua Dom Pedro II', city: 'São Paulo', state: 'SP' });

    expect(found.status === 'found' && found.candidates.map((candidate) => candidate.street)).toEqual([
      'Rua Dom Pedro II',
      'Parque Dom Pedro II',
      'Travessa Dom Pedro II',
    ]);
  });

  it('ranks the whole held list per search, so a Travessa searched after a Rua of the same name comes first, and cuts it to ten', async () => {
    const rows = [
      ...Array.from({ length: 12 }, (_, index) => row(`0302${String(index).padStart(4, '0')}`, { logradouro: 'Rua Tamandaré', localidade: 'Santos' })),
      row('03030-000', { logradouro: 'Travessa Tamandaré', localidade: 'Santos' }),
    ];
    const fetch = stubFetch(ok(rows));
    const engine = engineWith(fetch);

    const rua = await engine.search({ street: 'Rua Tamandaré', city: 'Santos', state: 'SP' });
    const travessa = await engine.search({ street: 'Travessa Tamandaré', city: 'Santos', state: 'SP' });

    expect(MAX_CANDIDATES).toBe(10);
    expect(rua.status === 'found' && rua.candidates).toHaveLength(10);
    expect(rua.status === 'found' && rua.candidates.every((candidate) => candidate.street === 'Rua Tamandaré')).toBe(true);
    expect(travessa.status === 'found' && travessa.candidates[0]?.street).toBe('Travessa Tamandaré');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('keeps the real street in the top ten when its name starts with a kind word (FUT-4889, F1)', async () => {
    const rows = [
      ...Array.from({ length: 12 }, (_, index) => row(`0404${String(index).padStart(4, '0')}`, { logradouro: 'Travessa Rica', localidade: 'Osasco' })),
      row('04050-000', { logradouro: 'Rua Vila Rica', localidade: 'Osasco' }),
    ];

    const found = await engineWith(stubFetch(ok(rows))).search({ street: 'Vila Rica', city: 'Osasco', state: 'SP' });

    expect(found.status === 'found' && found.candidates).toHaveLength(10);
    expect(found.status === 'found' && found.candidates[0]?.street).toBe('Rua Vila Rica');
  });

  it('asks ViaCEP with a kind that starts names kept, and keeps it apart from the bare name in the cache', async () => {
    const fetch = stubFetch(ok([row('01002-020', { logradouro: 'Viaduto do Chá', localidade: 'São Paulo' })]));
    const engine = engineWith(fetch);

    await engine.search({ street: 'Viaduto do Chá', city: 'São Paulo', state: 'SP' });

    expect(fetch).toHaveBeenCalledWith('https://viacep.com.br/ws/SP/S%C3%A3o%20Paulo/Viaduto%20do%20Ch%C3%A1/json/', expect.anything());
    expect(await engine.isFree({ street: 'Viaduto do Chá', city: 'São Paulo', state: 'SP' })).toBe(true);
    expect(await engine.isFree({ street: 'Rua do Chá', city: 'São Paulo', state: 'SP' })).toBe(false);
  });
});

describe('the street search engine around the provider', () => {
  const search: StreetSearch = { street: 'Rua Dom Pedro II', city: ' Guarulhos ', state: ' sp ' };

  it('names the searched town on every answer, trimmed and upper-cased', async () => {
    expect(await engineWith(stubFetch(ok([]))).search(search)).toMatchObject({ city: 'Guarulhos', state: 'SP' });
    expect(await engineWith(stubFetch(status(500))).search(search)).toMatchObject({ status: 'failed', city: 'Guarulhos', state: 'SP' });
  });

  it('is free for a search that cannot be asked, false for one not held', async () => {
    const engine = engineWith(stubFetch(ok([])));

    expect(await engine.isFree({ street: 'Rua X', city: 'Guarulhos', state: 'SP' })).toBe(true);
    expect(await engine.isFree(search)).toBe(false);
  });

  it('shares one provider round between concurrent searches of one street', async () => {
    const fetch = stubFetch(ok([row('07010-000')]));
    const engine = engineWith(fetch);

    const [first, second] = await Promise.all([engine.search(search), engine.search({ ...search, street: 'R. Dom Pedro II' })]);

    expect(codesOf(first)).toEqual(['07010000']);
    expect(codesOf(second)).toEqual(['07010000']);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('takes a cache that throws or rejects as a miss on read and a skipped write', async () => {
    const broken: StreetSearchCache = {
      get: () => Promise.reject(new Error('store down')),
      set: () => {
        throw new Error('store down');
      },
    };
    const fetch = stubFetch(ok([row('07010-000')]));
    const engine = engineWith(fetch, broken);

    expect(codesOf(await engine.search(search))).toEqual(['07010000']);
    expect(codesOf(await engine.search(search))).toEqual(['07010000']);
    expect(await engine.isFree(search)).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('answers no candidates and asks nothing for a country with no street search', async () => {
    const fetch = stubFetch(ok([row('07010-000')]));
    const engine = createStreetSearchEngine({
      country: brazil,
      provider: undefined,
      cache: createMemoryStreetSearchCache(),
      http: createGetJson(fetch, 'Host/1.0'),
    });

    expect(await engine.search(search)).toEqual({ status: 'found', candidates: [], city: 'Guarulhos', state: 'SP' });
    expect(await engine.isFree(search)).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps a row with no eight-digit code out of the list', async () => {
    const fetch = stubFetch(ok([row('0701'), { cep: 7010000 }, null, row('07010-000')]));

    expect(codesOf(await engineWith(fetch).search(search))).toEqual(['07010000']);
  });
});

describe('stretchOf (FUT-7207)', () => {
  it('drops one pair of outer parentheses', () => {
    expect(stretchOf('(Jd S Maria)')).toBe('Jd S Maria');
    expect(stretchOf(' ((Vila)) ')).toBe('(Vila)');
    expect(stretchOf('( lado ímpar )')).toBe('lado ímpar');
  });

  it('gives no stretch for an empty pair or an empty text', () => {
    expect(stretchOf('()')).toBeNull();
    expect(stretchOf('')).toBeNull();
    expect(stretchOf(undefined)).toBeNull();
  });

  it('keeps a plain stretch, and parentheses that are not one outer pair, as they are', () => {
    expect(stretchOf('até 900/901')).toBe('até 900/901');
    expect(stretchOf('de 1 a 99 (lado par)')).toBe('de 1 a 99 (lado par)');
    expect(stretchOf('(')).toBe('(');
    expect(stretchOf('(Vila) e (Jd)')).toBe('(Vila) e (Jd)');
  });

  it('strips the stretch of a provider row', async () => {
    const fetch = stubFetch(ok([row('07010-000', { complemento: '(Jd S Maria)' }), row('07010-001', { complemento: '()' })]));
    const found = await engineWith(fetch).search({ street: 'Rua Dom Pedro II', city: 'Guarulhos', state: 'SP' });

    expect(found.status === 'found' && found.candidates.map((candidate) => candidate.stretch)).toEqual(['Jd S Maria', null]);
  });
});

describe('the BR street-search provider', () => {
  it('is the registry entry of Brazil, judging states by the 27 federative units', () => {
    expect(brazil.streetSearch).toBe(viaCepStreetSearchProvider);
    expect(viaCepStreetSearchProvider.isState('SP')).toBe(true);
    expect(viaCepStreetSearchProvider.isState('ZZ')).toBe(false);
  });
});

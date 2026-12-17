import { describe, expect, it, vi } from 'vitest';

import { brazil } from '../../countries/br';
import { createMemoryPostalCodeCache, type CachedAnswer, type PostalCodeCache } from '../cache';
import { createLookupEngine } from '../engine';
import { createGetJson } from '../transport';
import type { FetchPort, FetchResponse, PostalCodeProvider, ProviderOutcome } from '../types';

const FOUND_BODY = { cep: '01310100', state: 'SP', city: 'Sao Paulo', neighborhood: 'Bela Vista', street: 'Avenida Paulista' };

const json = (status: number, body: unknown = {}): FetchResponse => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => Promise.resolve(body),
});

type Step = FetchResponse | Error;

/** A fetch port answering BrasilAPI and ViaCEP calls from their own queues; the last step repeats. */
function fakeFetch(steps: { brasilapi: Step[]; viacep: Step[] }) {
  const counts = { brasilapi: 0, viacep: 0 };
  const port = vi.fn<FetchPort>((url) => {
    const provider = url.includes('brasilapi') ? 'brasilapi' : 'viacep';
    const queue = steps[provider];
    const step = queue[Math.min(counts[provider]++, queue.length - 1)];
    if (step === undefined) return Promise.reject(new Error(`no step for ${provider}`));
    return step instanceof Error ? Promise.reject(step) : Promise.resolve(step);
  });
  return { port, counts };
}

function engineWith(port: FetchPort, cache: PostalCodeCache = createMemoryPostalCodeCache()) {
  return createLookupEngine({ country: brazil, providers: brazil.providers, cache, http: createGetJson(port, 'Host/1.0') });
}

/** A provider answering a fixed outcome, counting its calls. */
function fixedProvider(name: string, outcome: ProviderOutcome): PostalCodeProvider & { calls: number } {
  const provider = {
    name,
    calls: 0,
    lookup: () => {
      provider.calls += 1;
      return Promise.resolve(outcome);
    },
  };
  return provider;
}

function engineOver(providers: PostalCodeProvider[], cache: PostalCodeCache = createMemoryPostalCodeCache()) {
  return createLookupEngine({ country: brazil, providers, cache, http: () => Promise.reject(new Error('unused')) });
}

describe('lookup engine', () => {
  it('answers failed(network) when every provider is unreachable, and asks again next time', async () => {
    const { port } = fakeFetch({
      brasilapi: [new TypeError('fetch failed'), json(200, FOUND_BODY)],
      viacep: [new TypeError('fetch failed')],
    });
    const engine = engineWith(port);

    expect(await engine.lookup('01310-100')).toEqual({ status: 'failed', reason: 'network' });
    expect(await engine.isFree('01310-100')).toBe(false);

    const second = await engine.lookup('01310-100');
    expect(second.status).toBe('found');
    expect(port).toHaveBeenCalledTimes(3);
  });

  it('answers failed(timeout) when every provider times out', async () => {
    const timeout = () => new DOMException('The operation timed out.', 'TimeoutError');
    const { port } = fakeFetch({ brasilapi: [timeout()], viacep: [timeout()] });

    expect(await engineWith(port).lookup('01310100')).toEqual({ status: 'failed', reason: 'timeout' });
  });

  it('answers failed(http) when both providers answer 5xx, and caches nothing', async () => {
    const { port } = fakeFetch({ brasilapi: [json(500)], viacep: [json(503)] });
    const engine = engineWith(port);

    expect(await engine.lookup('01310100')).toEqual({ status: 'failed', reason: 'http' });
    await engine.lookup('01310100');
    expect(port).toHaveBeenCalledTimes(4);
  });

  it('caches a notFound every provider agreed on: the second call asks no provider', async () => {
    const { port } = fakeFetch({ brasilapi: [json(404)], viacep: [json(200, { erro: true })] });
    const engine = engineWith(port);

    expect(await engine.lookup('99999-999')).toEqual({ status: 'notFound' });
    expect(port).toHaveBeenCalledTimes(2);
    expect(await engine.isFree('99999999')).toBe(true);

    expect(await engine.lookup('99999999')).toEqual({ status: 'notFound' });
    expect(port).toHaveBeenCalledTimes(2);
  });

  it('does not cache a notFound when another provider failed: the second call asks again', async () => {
    const { port } = fakeFetch({ brasilapi: [json(404)], viacep: [json(503)] });
    const engine = engineWith(port);

    expect(await engine.lookup('99999999')).toEqual({ status: 'notFound' });
    expect(await engine.isFree('99999999')).toBe(false);
    expect(await engine.lookup('99999999')).toEqual({ status: 'notFound' });
    expect(port).toHaveBeenCalledTimes(4);
  });

  it('finds the address through ViaCEP when BrasilAPI is down', async () => {
    const { port, counts } = fakeFetch({
      brasilapi: [json(502)],
      viacep: [json(200, { cep: '13010-000', logradouro: 'Rua A', bairro: 'Centro', localidade: 'Campinas', uf: 'SP' })],
    });

    expect(await engineWith(port).lookup('13010-000')).toEqual({
      status: 'found',
      address: { postalCode: '13010000', street: 'Rua A', neighborhood: 'Centro', city: 'Campinas', state: 'SP' },
    });
    expect(counts).toEqual({ brasilapi: 1, viacep: 1 });
  });

  it('answers a malformed code notFound with no provider call, and it is free', async () => {
    const { port } = fakeFetch({ brasilapi: [json(200, FOUND_BODY)], viacep: [json(200, FOUND_BODY)] });
    const engine = engineWith(port);

    for (const raw of ['123', '', '0131010', 'abcdefgh']) {
      expect(await engine.lookup(raw)).toEqual({ status: 'notFound' });
      expect(await engine.isFree(raw)).toBe(true);
    }
    expect(port).not.toHaveBeenCalled();
  });

  it('caches a found answer under the bare code, whatever the typed mask', async () => {
    const { port } = fakeFetch({ brasilapi: [json(200, FOUND_BODY)], viacep: [json(500)] });
    const engine = engineWith(port);

    expect(await engine.isFree('01310-100')).toBe(false);
    const first = await engine.lookup('01310-100');
    expect(await engine.isFree('01310100')).toBe(true);
    expect(await engine.lookup('01310100')).toEqual(first);
    expect(port).toHaveBeenCalledTimes(1);
  });

  it('shares one provider round between concurrent lookups of one code', async () => {
    const { port } = fakeFetch({ brasilapi: [json(200, FOUND_BODY)], viacep: [json(500)] });
    const engine = engineWith(port);

    const [first, second] = await Promise.all([engine.lookup('01310-100'), engine.lookup('01310100')]);

    expect(second).toEqual(first);
    expect(port).toHaveBeenCalledTimes(1);
  });

  it('reads and writes an async cache port', async () => {
    const held = new Map<string, CachedAnswer>();
    const cache: PostalCodeCache = {
      get: (key) => Promise.resolve(held.get(key)),
      set: (key, answer) => {
        held.set(key, answer);
        return Promise.resolve();
      },
    };
    const { port } = fakeFetch({ brasilapi: [json(200, FOUND_BODY)], viacep: [json(500)] });
    const engine = engineWith(port, cache);

    await engine.lookup('01310100');
    expect(held.get('BR:01310100')?.status).toBe('found');
    expect(await engine.isFree('01310-100')).toBe(true);
  });

  it('takes a cache that throws or rejects on read as a miss, and asks the providers', async () => {
    for (const get of [() => Promise.reject(new Error('store down')), () => { throw new Error('store down'); }]) {
      const cache: PostalCodeCache = { get, set: () => undefined };
      const { port } = fakeFetch({ brasilapi: [json(200, FOUND_BODY)], viacep: [json(500)] });
      const engine = engineWith(port, cache);

      expect((await engine.lookup('01310100')).status).toBe('found');
      expect(await engine.isFree('01310100')).toBe(false);
      expect(port).toHaveBeenCalledTimes(1);
    }
  });

  it('still answers when the cache throws or rejects on write, and holds nothing', async () => {
    for (const set of [() => Promise.reject(new Error('store down')), () => { throw new Error('store down'); }]) {
      const cache: PostalCodeCache = { get: () => undefined, set };
      const { port } = fakeFetch({ brasilapi: [json(200, FOUND_BODY)], viacep: [json(500)] });
      const engine = engineWith(port, cache);

      expect((await engine.lookup('01310100')).status).toBe('found');
      expect((await engine.lookup('01310100')).status).toBe('found');
      expect(port).toHaveBeenCalledTimes(2);
    }
  });
});

describe('aggregation', () => {
  it('stops at the first provider that finds the code', async () => {
    const found = fixedProvider('a', { status: 'found', address: { postalCode: '01310100', street: null, neighborhood: null, city: 'X', state: 'SP' } });
    const later = fixedProvider('b', { status: 'notFound' });

    expect((await engineOver([found, later]).lookup('01310100')).status).toBe('found');
    expect(later.calls).toBe(0);
  });

  it('prefers notFound over failed, in either order', async () => {
    const failedFirst = [fixedProvider('a', { status: 'failed', reason: 'timeout' }), fixedProvider('b', { status: 'notFound' })];
    const notFoundFirst = [fixedProvider('a', { status: 'notFound' }), fixedProvider('b', { status: 'failed', reason: 'http' })];

    expect(await engineOver(failedFirst).lookup('01310100')).toEqual({ status: 'notFound' });
    expect(await engineOver(notFoundFirst).lookup('01310100')).toEqual({ status: 'notFound' });
  });

  it('reports the first failure reason when every provider failed', async () => {
    const providers = [fixedProvider('a', { status: 'failed', reason: 'limited' }), fixedProvider('b', { status: 'failed', reason: 'http' })];

    expect(await engineOver(providers).lookup('01310100')).toEqual({ status: 'failed', reason: 'limited' });
  });

  it('never caches a failure', async () => {
    const failing = fixedProvider('a', { status: 'failed', reason: 'network' });
    const engine = engineOver([failing]);

    await engine.lookup('01310100');
    await engine.lookup('01310100');
    expect(failing.calls).toBe(2);
  });
});

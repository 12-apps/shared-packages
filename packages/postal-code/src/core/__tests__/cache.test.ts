import { describe, expect, it } from 'vitest';

import { createMemoryPostalCodeCache, DEFAULT_CACHE_TTL_MS, type CachedAnswer } from '../cache';

const FOUND: CachedAnswer = {
  status: 'found',
  address: { postalCode: '01310100', street: 'Avenida Paulista', neighborhood: null, city: 'Sao Paulo', state: 'SP' },
};

describe('createMemoryPostalCodeCache', () => {
  it('holds an answer under its key', () => {
    const cache = createMemoryPostalCodeCache();
    cache.set('BR:01310100', FOUND);

    expect(cache.get('BR:01310100')).toEqual(FOUND);
    expect(cache.get('BR:99999999')).toBeUndefined();
  });

  it('holds an answer for 24 hours by default, then forgets it', () => {
    let clock = 1_000_000;
    const cache = createMemoryPostalCodeCache({ now: () => clock });
    cache.set('BR:01310100', { status: 'notFound' });

    clock += DEFAULT_CACHE_TTL_MS - 1;
    expect(cache.get('BR:01310100')).toEqual({ status: 'notFound' });

    clock += 1;
    expect(cache.get('BR:01310100')).toBeUndefined();
    expect(DEFAULT_CACHE_TTL_MS).toBe(24 * 60 * 60 * 1_000);
  });

  it('takes its own time limit', () => {
    let clock = 0;
    const cache = createMemoryPostalCodeCache({ ttlMs: 50, now: () => clock });
    cache.set('BR:01310100', FOUND);

    clock = 49;
    expect(cache.get('BR:01310100')).toEqual(FOUND);
    clock = 50;
    expect(cache.get('BR:01310100')).toBeUndefined();
  });

  it('keeps instances apart', () => {
    const first = createMemoryPostalCodeCache();
    const second = createMemoryPostalCodeCache();
    first.set('BR:01310100', FOUND);

    expect(second.get('BR:01310100')).toBeUndefined();
  });
});

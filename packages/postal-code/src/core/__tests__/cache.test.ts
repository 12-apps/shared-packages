import { describe, expect, it } from 'vitest';

import {
  createMemoryPostalCodeCache,
  createMemoryStreetSearchCache,
  DEFAULT_CACHE_MAX_ENTRIES,
  DEFAULT_CACHE_TTL_MS,
  type CachedAnswer,
} from '../cache';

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

describe('the memory cache size bound', () => {
  it('holds at most its maximum, evicting the oldest entry first', () => {
    const cache = createMemoryPostalCodeCache({ maxEntries: 2 });
    cache.set('a', FOUND);
    cache.set('b', FOUND);
    cache.set('c', FOUND);

    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toEqual(FOUND);
    expect(cache.get('c')).toEqual(FOUND);
  });

  it('counts a rewritten key as the newest entry', () => {
    const cache = createMemoryPostalCodeCache({ maxEntries: 2 });
    cache.set('a', FOUND);
    cache.set('b', FOUND);
    cache.set('a', { status: 'notFound' });
    cache.set('c', FOUND);

    expect(cache.get('a')).toEqual({ status: 'notFound' });
    expect(cache.get('b')).toBeUndefined();
  });

  it('holds five thousand answers by default, and the street search cache is bounded too', () => {
    expect(DEFAULT_CACHE_MAX_ENTRIES).toBe(5_000);
    const cache = createMemoryStreetSearchCache();
    for (let index = 0; index <= DEFAULT_CACHE_MAX_ENTRIES; index += 1) cache.set(`k${index}`, []);

    expect(cache.get('k0')).toBeUndefined();
    expect(cache.get('k1')).toEqual([]);
    expect(cache.get(`k${DEFAULT_CACHE_MAX_ENTRIES}`)).toEqual([]);
  });

  it('refuses a maximum that is not a positive integer', () => {
    expect(() => createMemoryPostalCodeCache({ maxEntries: 0 })).toThrow(TypeError);
    expect(() => createMemoryPostalCodeCache({ maxEntries: 1.5 })).toThrow(TypeError);
  });
});

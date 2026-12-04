import { describe, expect, it } from 'vitest';

import { parseData, providerCodeOf, trimBody } from './body';

describe('trimBody', () => {
  it('trims whitespace and drops an empty body', () => {
    expect(trimBody('  hi \n')).toBe('hi');
    expect(trimBody('   ')).toBeUndefined();
  });

  it('cuts to at most 2 KB of UTF-8 without a broken character', () => {
    const cut = trimBody('é'.repeat(3000)) ?? '';
    expect(new TextEncoder().encode(cut).length).toBeLessThanOrEqual(2048);
    expect(cut).toBe('é'.repeat(1024));
  });
});

describe('providerCodeOf', () => {
  it('reads error.code first (Meta Graph)', () => {
    expect(providerCodeOf('{"error":{"code":131030,"message":"x"},"code":"outer"}')).toBe('131030');
  });

  it('falls back to a top-level code', () => {
    expect(providerCodeOf('{"code":"card_declined"}')).toBe('card_declined');
  });

  it('is undefined for text or a JSON body without a code', () => {
    expect(providerCodeOf('Bad Gateway')).toBeUndefined();
    expect(providerCodeOf('{"message":"x"}')).toBeUndefined();
    expect(providerCodeOf('null')).toBeUndefined();
  });
});

describe('parseData', () => {
  it('parses JSON by content type', () => {
    expect(parseData('{"a":1}', 'application/json; charset=utf-8')).toEqual({ a: 1 });
    expect(parseData('{"a":1}', 'application/problem+json')).toEqual({ a: 1 });
  });

  it('returns text otherwise, and undefined when empty', () => {
    expect(parseData('{"a":1}', 'text/plain')).toBe('{"a":1}');
    expect(parseData('not json', 'application/json')).toBe('not json');
    expect(parseData('', 'application/json')).toBeUndefined();
  });
});

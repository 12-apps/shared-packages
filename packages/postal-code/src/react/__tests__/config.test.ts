import { describe, expect, it } from 'vitest';

import { postalCodeWebManifest } from '../../manifest/web';
import { postalCodeManifest } from '../../manifest';
import type { PostalCodeConfig } from '../config';
import { createWebPostalCode } from '../create-web-postal-code';

const WORDS = {
  label: 'Postal code',
  placeholder: '00000-000',
  loading: 'Looking up',
  found: 'Filled',
  notFound: 'Unknown code',
  failed: 'Type the address',
};

const VALID: PostalCodeConfig = {
  country: 'BR',
  lookup: async () => ({ status: 'notFound' }),
  words: WORDS,
  testIdPrefix: 'place',
};

/** A config with one key changed, past the type checker, as a JS host could pass it. */
const broken = (patch: Record<string, unknown>) => ({ ...VALID, ...patch }) as unknown as PostalCodeConfig;

describe('createWebPostalCode', () => {
  it('returns the field for a complete config', () => {
    expect(typeof createWebPostalCode(VALID).PostalCodeField).toBe('function');
  });

  it.each([
    ['lookup', { lookup: undefined }, /config\.lookup is required/],
    ['testIdPrefix', { testIdPrefix: '' }, /config\.testIdPrefix is required/],
    ['words', { words: undefined }, /config\.words is required/],
    ['a word', { words: { ...WORDS, failed: '' } }, /config\.words\.failed is required/],
    ['a missing word', { words: { ...WORDS, notFound: undefined } }, /config\.words\.notFound is required/],
    ['country', { country: 'US' }, /no registry entry for country "US"/],
    ['focusNumber', { focusNumber: 'number' }, /config\.focusNumber must be a function/],
  ])('refuses a config with no valid %s, when the host builds it', (_name, patch, message) => {
    expect(() => createWebPostalCode(broken(patch))).toThrow(message);
  });
});

describe('the web manifest', () => {
  it('is a plain object whose surface is createWebPostalCode', () => {
    expect(postalCodeWebManifest.name).toBe(postalCodeManifest.name);
    expect(postalCodeWebManifest.surface.create).toBe(createWebPostalCode);
    expect(Object.keys(postalCodeWebManifest)).toEqual(['name', 'surface']);
  });

  it('is inventoried by the shared manifest', () => {
    expect(postalCodeManifest.web).toEqual(['surface']);
  });
});

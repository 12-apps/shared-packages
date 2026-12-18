// @vitest-environment jsdom
/**
 * The staff keys of the config: a street search needs its report port and
 * its words, and a required field needs the words.
 */
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { PostalCodeConfig } from '../config';
import { resolvePostalCodeConfig } from '../config';
import { createWebPostalCode } from '../create-web-postal-code';
import { EMPTY, PREFIX, WORDS } from './harness';
import { STAFF, STEP } from './staff-harness';

const BASE: PostalCodeConfig = {
  country: 'BR',
  lookup: async () => ({ status: 'notFound' }),
  words: WORDS,
  testIdPrefix: PREFIX,
};

const SEARCH: PostalCodeConfig = {
  ...BASE,
  searchByStreet: async () => ({ status: 'found', candidates: [], city: null, state: null }),
  report: vi.fn(),
  staffWords: STAFF,
};

/** A config with keys changed past the type checker, as a JS host could pass it. */
const broken = (patch: Record<string, unknown>) => ({ ...SEARCH, ...patch }) as unknown as PostalCodeConfig;

describe('the staff keys', () => {
  it('defaults the street search to auto', () => {
    expect(resolvePostalCodeConfig(SEARCH).streetSearch).toBe('auto');
    expect(resolvePostalCodeConfig({ ...SEARCH, streetSearch: 'onRequest', staffWords: { ...STAFF, ...STEP } }).streetSearch).toBe('onRequest');
  });

  it('takes a config with no staff key at all', () => {
    expect(resolvePostalCodeConfig(BASE).searchByStreet).toBeUndefined();
  });

  it.each([
    ['a search that is not a function', { searchByStreet: 'yes' }, /config\.searchByStreet must be a function/],
    ['a search with no report', { report: undefined }, /config\.report is required with config\.searchByStreet/],
    ['a search with no staff words', { staffWords: undefined }, /config\.staffWords is required with config\.searchByStreet/],
    ['on request with no step word', { streetSearch: 'onRequest' }, /config\.staffWords\.dontKnowPostalCode is required with config\.streetSearch 'onRequest'/],
    ['on request with a blank step word', { streetSearch: 'onRequest', staffWords: { ...STAFF, ...STEP, close: ' ' } }, /config\.staffWords\.close is required with/],
    ['an unknown mode', { streetSearch: 'never' }, /config\.streetSearch must be 'auto' or 'onRequest'/],
    ['a blank staff word', { staffWords: { ...STAFF, limited: ' ' } }, /config\.staffWords\.limited is required/],
    ['staff words that are not an object', { staffWords: 'words' }, /config\.staffWords must be an object/],
  ])('refuses %s', (_name, patch, message) => {
    expect(() => createWebPostalCode(broken(patch))).toThrow(message);
  });
});

describe('the field', () => {
  it('refuses a required field when the config has no staff words', () => {
    const { PostalCodeField } = createWebPostalCode(BASE);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<PostalCodeField address={EMPTY} onAddressChange={vi.fn()} required />)).toThrow(
      /config\.staffWords is required for a required field/,
    );
  });

  it('refuses "no postal code" with no handler for the box', () => {
    const { PostalCodeField } = createWebPostalCode(SEARCH);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<PostalCodeField address={EMPTY} onAddressChange={vi.fn()} required allowNoPostalCode />)).toThrow(
      /onNoPostalCodeChange is required with allowNoPostalCode/,
    );
  });
});

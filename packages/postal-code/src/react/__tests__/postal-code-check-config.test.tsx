// @vitest-environment jsdom
/**
 * The doubt's configuration: `doubtCheck` and `checkWords` are checked, the
 * mode defaults to live, and the hook and the warning refuse a config that
 * cannot ask. `splitByStreet` keeps the typed street's own codes first.
 */
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { PostalCodeConfig } from '../config';
import { resolvePostalCodeConfig } from '../config';
import { createWebPostalCode } from '../create-web-postal-code';
import { splitByStreet } from '../street-candidates';
import { CHECK_WORDS, RETYPED } from './check-harness';
import { PREFIX, WORDS } from './harness';
import { STAFF, candidate } from './staff-harness';

const BASE: PostalCodeConfig = {
  country: 'BR',
  lookup: async () => ({ status: 'notFound' }),
  words: WORDS,
  testIdPrefix: PREFIX,
  searchByStreet: async () => ({ status: 'found', candidates: [], city: null, state: null }),
  report: vi.fn(),
  staffWords: STAFF,
  checkWords: CHECK_WORDS,
};

const broken = (patch: Record<string, unknown>): PostalCodeConfig => ({ ...BASE, ...patch }) as unknown as PostalCodeConfig;

describe('the doubt keys', () => {
  it('defaults the mode to live', () => {
    expect(resolvePostalCodeConfig(BASE).doubtCheck).toBe('live');
  });

  it('takes onSave', () => {
    expect(resolvePostalCodeConfig({ ...BASE, doubtCheck: 'onSave' }).doubtCheck).toBe('onSave');
  });

  it('takes a config with no doubt key at all', () => {
    const { checkWords: _words, ...bare } = BASE;
    expect(() => resolvePostalCodeConfig(bare)).not.toThrow();
  });

  it('refuses a mode that is neither', () => {
    expect(() => resolvePostalCodeConfig(broken({ doubtCheck: 'always' }))).toThrow(/doubtCheck/);
  });

  it.each(['mismatch', 'saveDoubt', 'findPostalCode', 'clearPostalCode', 'otherStreets', 'notFound'])('refuses checkWords with no %s', (key) => {
    expect(() => resolvePostalCodeConfig(broken({ checkWords: { ...CHECK_WORDS, [key]: undefined } }))).toThrow(new RegExp(`checkWords.${key}`));
  });

  it('refuses a blank word', () => {
    expect(() => resolvePostalCodeConfig(broken({ checkWords: { ...CHECK_WORDS, notFound: ' ' } }))).toThrow(/checkWords.notFound/);
  });

  it('refuses checkWords that are not an object', () => {
    expect(() => resolvePostalCodeConfig(broken({ checkWords: 'words' }))).toThrow(/checkWords/);
  });
});

describe('the pieces refuse a config that cannot ask', () => {
  function Probe({ config }: { readonly config: PostalCodeConfig }): null {
    const { usePostalCodeDoubt } = createWebPostalCode(config);
    usePostalCodeDoubt({ address: RETYPED, armed: true });
    return null;
  }

  it('the hook throws with no checkWords', () => {
    const { checkWords: _words, ...bare } = BASE;
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Probe config={bare} />)).toThrow(/checkWords/);
  });
});

describe('splitByStreet', () => {
  it('puts the typed street’s own codes first, and a code naming no street among them', () => {
    const own = candidate('07010000', 'Rua Dom Pedro II');
    const nameless = candidate('07010001', null);
    const other = candidate('04407140', 'Travessa Dom Pedro II');
    expect(splitByStreet([other, own, nameless], 'Rua Dom Pedro II')).toEqual({ own: [own, nameless], other: [other] });
  });
});

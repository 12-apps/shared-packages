/**
 * Whether a postal code's own street and town fit what the form holds (the
 * CEP doubt): the street by its name alone, the town by its key, the state
 * as written; only what both sides name is compared.
 */
import { describe, expect, it } from 'vitest';

import { postalCodeFitsPlace } from '../street-match';

const PAULISTA = { street: 'Avenida Paulista', city: 'São Paulo', state: 'SP' };

describe('postalCodeFitsPlace', () => {
  it('fits the same street, written shorter', () => {
    expect(postalCodeFitsPlace(PAULISTA, { street: 'Av. Paulista', city: 'sao paulo', state: 'sp' })).toBe(true);
  });

  it('fits a street of another kind with the same name (the owner, 2026-11-14)', () => {
    expect(postalCodeFitsPlace(PAULISTA, { street: 'Rua Paulista', city: 'São Paulo', state: 'SP' })).toBe(true);
  });

  it.each([
    ['another street', { street: 'Rua Dom Pedro II', city: 'São Paulo', state: 'SP' }],
    ['another town', { street: 'Avenida Paulista', city: 'Guarulhos', state: 'SP' }],
    ['another state', { street: 'Avenida Paulista', city: 'São Paulo', state: 'RJ' }],
  ])('does not fit %s', (_case, typed) => {
    expect(postalCodeFitsPlace(PAULISTA, typed)).toBe(false);
  });

  it.each([
    ['a form with no street typed', { street: '', city: 'São Paulo', state: 'SP' }],
    ['a form with no town typed', { street: 'Avenida Paulista', city: '', state: '' }],
    ['a form of nulls', { street: null, city: null, state: null }],
  ])('is no conflict for %s', (_case, typed) => {
    expect(postalCodeFitsPlace(PAULISTA, typed)).toBe(true);
  });

  it('is no conflict for a code that names nothing', () => {
    expect(postalCodeFitsPlace({ street: null, city: null, state: null }, { street: 'Rua Sete', city: 'Osasco', state: 'SP' })).toBe(true);
  });
});

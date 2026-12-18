import { describe, expect, it } from 'vitest';

import { rankByStreet, sameStreet, sameStreetExactly, streetQuery, townKey } from '../street-match';

/**
 * How a Brazilian street is read, ported in meaning from the earlier
 * street-match suite (the ranking half; the doubt half stays with the form).
 */

describe('streetQuery', () => {
  it('drops only the kind from the query', () => {
    expect(streetQuery('Rua Dom Pedro II')).toBe('Dom Pedro II');
    expect(streetQuery('Av.  Paulista')).toBe('Paulista');
    // A one-word street keeps its word.
    expect(streetQuery('Avenida')).toBe('Avenida');
  });
});

describe('townKey', () => {
  it('compares towns without case or accents', () => {
    expect(townKey('São Paulo')).toBe(townKey('sao paulo'));
    expect(townKey('  Guarulhos ')).toBe('guarulhos');
  });
});

describe('sameStreet — a street kind counts where both name one (FUT-4889)', () => {
  it('is not the typed Rua when the code names a Parque or a Travessa of the same name', () => {
    expect(sameStreet('Parque Dom Pedro II', 'Rua Dom Pedro II')).toBe(false);
    expect(sameStreet('Travessa Dom Pedro II', 'Rua Dom Pedro II')).toBe(false);
    expect(sameStreet('Tv. Dom Pedro II', 'Travessa Dom Pedro II')).toBe(true);
  });

  it('fits any kind when one side names none, and every spelling of one kind', () => {
    expect(sameStreet('Rua Dom Pedro II', 'Dom Pedro II')).toBe(true);
    expect(sameStreet('Avenida Paulista', 'Av. Paulista')).toBe(true);
    expect(sameStreet('R. Augusta', 'Rua Augusta')).toBe(true);
  });
});

/** Typed, then the code's own street (FUT-4889 round 1, F1): a name that starts with a kind word. */
const NAME_STARTS_WITH_A_KIND: readonly (readonly [string, string])[] = [
  ['Vila Rica', 'Rua Vila Rica'],
  ['Vila Madalena', 'Rua Vila Madalena'],
  ['Parque das Flores', 'Rua Parque das Flores'],
  ['Ponte Nova', 'Rua Ponte Nova'],
  ['Marginal Tietê', 'Rua Marginal Tietê'],
  ['Rua Alameda Santos', 'Alameda Santos'],
];

describe('a name that starts with a kind word (FUT-4889, F1)', () => {
  it.each(NAME_STARTS_WITH_A_KIND)('%s typed is the same street as %s', (typed, codeStreet) => {
    expect(sameStreet(codeStreet, typed)).toBe(true);
  });

  it('ranks the real street first among same-named streets of another kind', () => {
    const candidates = [
      { postalCode: '1', street: 'Travessa Rica' },
      { postalCode: '2', street: 'Rua Vila Rica do Sul' },
      { postalCode: '3', street: 'Rua Vila Rica' },
    ];
    expect(rankByStreet(candidates, 'Vila Rica')[0]?.postalCode).toBe('3');
  });

  it("keeps a kind that starts real names in the search's query", () => {
    expect(streetQuery('Viaduto do Chá')).toBe('Viaduto do Chá');
    expect(streetQuery('Ponte Rasa')).toBe('Ponte Rasa');
    expect(streetQuery('Parque das Flores')).toBe('Parque das Flores');
    expect(streetQuery('Marginal Tietê')).toBe('Marginal Tietê');
    // The ones that name a kind and nothing else are still dropped.
    expect(streetQuery('Rua Dom Pedro II')).toBe('Dom Pedro II');
    expect(streetQuery('Travessa Dom Pedro II')).toBe('Dom Pedro II');
  });
});

describe('the kind only ranks (the owner, 2026-11-14; F3)', () => {
  it('still lists another kind apart in the search: it is not the same street', () => {
    expect(sameStreet('Avenida Paulista', 'Rua Paulista')).toBe(false);
    expect(sameStreet('Rodovia Anhanguera', 'Via Anhanguera')).toBe(false);
  });
});

describe('rankByStreet', () => {
  it("puts the typed street's own codes first, each half in the order given", () => {
    const candidates = [
      { postalCode: '1', street: 'Parque Dom Pedro II' },
      { postalCode: '2', street: 'Rua Dom Pedro II' },
      { postalCode: '3', street: 'Travessa Dom Pedro II' },
      { postalCode: '4', street: 'Rua Dom Pedro II' },
      { postalCode: '5', street: null },
    ];
    expect(rankByStreet(candidates, 'Rua Dom Pedro II').map((candidate) => candidate.postalCode)).toEqual([
      '2',
      '4',
      '5',
      '1',
      '3',
    ]);
  });

  it('reads a kind spelt short as the same kind', () => {
    const candidates = [
      { postalCode: 'p', street: 'Parque Dom Pedro II' },
      { postalCode: 'r', street: 'R. Dom Pedro II' },
    ];
    expect(rankByStreet(candidates, 'Rua Dom Pedro II')[0]?.postalCode).toBe('r');
  });
});

describe('sameStreetExactly — the whole name, never a tail', () => {
  it('reads a street the typed one is only the tail of as another street', () => {
    expect(sameStreet('Rua Flor da Aurora', 'Rua da Aurora')).toBe(true);
    expect(sameStreetExactly('Rua Flor da Aurora', 'Rua da Aurora')).toBe(false);
    expect(sameStreet('Rua Brigadeiro Faria Lima', 'Rua Faria Lima')).toBe(true);
    expect(sameStreetExactly('Rua Brigadeiro Faria Lima', 'Rua Faria Lima')).toBe(false);
  });

  it('still reads two spellings of one street, and a kind left out, as one', () => {
    expect(sameStreetExactly('Av. Paulista', 'Avenida Paulista')).toBe(true);
    expect(sameStreetExactly('Paulista', 'Avenida Paulista')).toBe(true);
    expect(sameStreetExactly('Travessa Sete', 'Rua Sete')).toBe(false);
  });
});

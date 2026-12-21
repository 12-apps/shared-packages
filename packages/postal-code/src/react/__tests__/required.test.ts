/**
 * The required rule as a form holds it, and when the street search may ask.
 */
import { describe, expect, it } from 'vitest';

import {
  noPostalCodeTicked,
  postalCodeRequiredMet,
  postalCodeRequiredProblem,
  tickNoPostalCode,
  withoutDoubtedPostalCode,
} from '../required';
import { addressQuestion, streetQueryOf } from '../use-street-search';
import { EMPTY } from './harness';

const WORDS = { missing: 'Type the postal code.' };
const TICKED = { ticked: true, stash: '01310-100' };

describe('postalCodeRequiredProblem', () => {
  it('asks nothing while the rule is off', () => {
    expect(postalCodeRequiredProblem({ postalCode: '' }, { required: false }, WORDS, 'BR')).toBeNull();
  });

  it('marks an empty or incomplete code with the host sentence', () => {
    const problem = { field: 'postalCode', kind: 'missing', message: WORDS.missing };
    expect(postalCodeRequiredProblem({ postalCode: '' }, { required: true }, WORDS, 'BR')).toEqual(problem);
    expect(postalCodeRequiredProblem({ postalCode: '0131' }, { required: true }, WORDS, 'BR')).toEqual(problem);
  });

  it('lets a complete code on', () => {
    expect(postalCodeRequiredProblem({ postalCode: '01310-100' }, { required: true }, WORDS, 'BR')).toBeNull();
    expect(postalCodeRequiredMet({ postalCode: '01310-100' }, { required: true }, 'BR')).toBe(true);
  });

  // FUT-7655: the format's check cuts a BR code to eight digits, so a raw
  // "123456789" read as whole; a courier then refuses it.
  it('marks a BR code of nine or more digits, raw or masked, as missing', () => {
    const problem = { field: 'postalCode', kind: 'missing', message: WORDS.missing };
    for (const postalCode of ['123456789', '1234567890', '12345-6789', '01310-1000']) {
      expect(postalCodeRequiredProblem({ postalCode }, { required: true }, WORDS, 'BR')).toEqual(problem);
      expect(postalCodeRequiredMet({ postalCode }, { required: true }, 'BR')).toBe(false);
    }
  });

  it('lets an eight-digit BR code on, raw or masked', () => {
    for (const postalCode of ['12345678', '12345-678', '01310100', '01310-100']) {
      expect(postalCodeRequiredProblem({ postalCode }, { required: true }, WORDS, 'BR')).toBeNull();
      expect(postalCodeRequiredMet({ postalCode }, { required: true }, 'BR')).toBe(true);
    }
  });

  it('asks nothing of a nine-digit code while the rule is off', () => {
    expect(postalCodeRequiredProblem({ postalCode: '123456789' }, { required: false }, WORDS, 'BR')).toBeNull();
  });

  it('gives a doubted nine-digit code the doubt\'s sentence', () => {
    const both = { ...WORDS, doubted: 'This code does not match the street.' };
    expect(postalCodeRequiredProblem({ postalCode: '123456789' }, { required: true, doubt: '123456789' }, both, 'BR')).toEqual({ field: 'postalCode', kind: 'missing', message: both.doubted });
  });

  it('lets an empty code on while "no postal code" is ticked', () => {
    expect(postalCodeRequiredMet({ postalCode: '' }, { required: true, noPostalCode: TICKED }, 'BR')).toBe(true);
    expect(postalCodeRequiredMet({ postalCode: '' }, { required: true, noPostalCode: null }, 'BR')).toBe(false);
  });
});

/**
 * The CEP doubt (FUT-7628): moved from the origin host's own copy of the rule,
 * every case, adapted to this API.
 */
describe('withoutDoubtedPostalCode', () => {
  const place = (patch: Partial<typeof EMPTY>): typeof EMPTY => ({
    ...EMPTY,
    postalCode: '01310-100',
    street: 'Avenida Paulista',
    number: '1000',
    neighborhood: 'Bela Vista',
    city: 'São Paulo',
    state: 'SP',
    ...patch,
  });

  it('leaves the code in doubt out, and keeps the typed street and town', () => {
    const typed = place({ street: 'Rua Dom Pedro II', city: 'Guarulhos' });
    expect(withoutDoubtedPostalCode(typed, '01310-100')).toEqual({ ...typed, postalCode: '' });
  });

  it('keeps a code that is not the one in doubt, and any code when nothing is', () => {
    const typed = place({ postalCode: '07010-000' });
    expect(withoutDoubtedPostalCode(typed, '01310-100')).toBe(typed);
    expect(withoutDoubtedPostalCode(typed, null)).toBe(typed);
  });

  it('compares the code as typed, so an unmasked code is not the masked one in doubt', () => {
    const unmasked = place({ postalCode: '01310100' });
    expect(withoutDoubtedPostalCode(unmasked, '01310-100')).toBe(unmasked);
  });

  it('keeps an empty code, and any code when the doubt is undefined or empty', () => {
    const empty = place({ postalCode: '' });
    expect(withoutDoubtedPostalCode(empty, '')).toBe(empty);
    const typed = place({});
    expect(withoutDoubtedPostalCode(typed, undefined)).toBe(typed);
    expect(withoutDoubtedPostalCode(typed, '')).toBe(typed);
  });
});

describe('the rule with the CEP doubt', () => {
  const DOOR = { ...EMPTY, street: 'Rua Sete', number: '45', neighborhood: 'Jardim Novo', city: 'São Paulo', state: 'SP' };
  const words = { missing: 'Informe o CEP ou marque “Registrar sem CEP”.' };

  it('asks for the code only while the rule is on, the code is short and the box unticked', () => {
    expect(postalCodeRequiredProblem(DOOR, { required: false }, words, 'BR')).toBeNull();
    expect(postalCodeRequiredProblem(DOOR, { required: true }, words, 'BR')).toEqual({ field: 'postalCode', kind: 'missing', message: words.missing });
    expect(postalCodeRequiredProblem({ ...DOOR, postalCode: '01310-1' }, { required: true }, words, 'BR')?.field).toBe('postalCode');
    expect(postalCodeRequiredProblem({ ...DOOR, postalCode: '01310-100' }, { required: true }, words, 'BR')).toBeNull();
    expect(postalCodeRequiredProblem(DOOR, { required: true, noPostalCode: { ticked: true, stash: '' } }, words, 'BR')).toBeNull();
    expect(postalCodeRequiredMet(DOOR, { required: true }, 'BR')).toBe(false);
    expect(postalCodeRequiredMet(DOOR, { required: false }, 'BR')).toBe(true);
  });

  // A doubted code is saved as none (`withoutDoubtedPostalCode`), so the rule judges it as none.
  it('asks again for a whole code the CEP check doubts, with the doubt\'s own sentence when the host has one', () => {
    const doubted = { ...DOOR, postalCode: '01310-100' };
    const both = { ...words, doubted: 'Este CEP não confere com a rua: corrija ou marque “Registrar sem CEP”.' };
    expect(postalCodeRequiredProblem(doubted, { required: true, doubt: '01310-100' }, both, 'BR')).toEqual({ field: 'postalCode', kind: 'missing', message: both.doubted });
    expect(postalCodeRequiredProblem(doubted, { required: true, doubt: '01310-100' }, words, 'BR')?.message).toBe(words.missing);
    expect(postalCodeRequiredMet(doubted, { required: true, doubt: '01310-100' }, 'BR')).toBe(false);
    expect(postalCodeRequiredMet(doubted, { required: true, doubt: '04538-133' }, 'BR')).toBe(true);
    expect(postalCodeRequiredMet(doubted, { required: false, doubt: '01310-100' }, 'BR')).toBe(true);
  });

  it('gives a short code the missing sentence even with a doubted sentence and another code in doubt', () => {
    const both = { ...words, doubted: 'doubted' };
    expect(postalCodeRequiredProblem({ ...DOOR, postalCode: '01310-1' }, { required: true, doubt: '04538-133' }, both, 'BR')?.message).toBe(words.missing);
    expect(postalCodeRequiredProblem(DOOR, { required: true, doubt: '01310-100' }, both, 'BR')?.message).toBe(words.missing);
  });

  it('counts the box only while the code is empty', () => {
    const ticked = { ticked: true, stash: '' };
    expect(postalCodeRequiredMet(DOOR, { required: true, noPostalCode: ticked }, 'BR')).toBe(true);
    expect(postalCodeRequiredProblem({ ...DOOR, postalCode: '01310-1' }, { required: true, noPostalCode: ticked }, words, 'BR')).toEqual({ field: 'postalCode', kind: 'missing', message: words.missing });
    expect(postalCodeRequiredMet({ ...DOOR, postalCode: '01310-1' }, { required: true, noPostalCode: ticked }, 'BR')).toBe(false);
    expect(postalCodeRequiredMet(DOOR, { required: true, noPostalCode: undefined }, 'BR')).toBe(false);
    expect(postalCodeRequiredMet(DOOR, { required: true, noPostalCode: { ticked: false, stash: '01310-1' } }, 'BR')).toBe(false);
  });

  it('does not count a ticked box over the code in doubt', () => {
    const ticked = { ticked: true, stash: '' };
    expect(postalCodeRequiredMet({ ...DOOR, postalCode: '01310-100' }, { required: true, doubt: '01310-100', noPostalCode: ticked }, 'BR')).toBe(false);
  });

  it('judges a call with no doubt exactly as before the doubt existed', () => {
    const both = { ...words, doubted: 'doubted' };
    for (const postalCode of ['', '0131', '01310-1', '01310-100', '01310100']) {
      const address = { ...DOOR, postalCode };
      for (const doubt of [undefined, null]) {
        expect(postalCodeRequiredProblem(address, { required: true, doubt }, both, 'BR')).toEqual(
          postalCodeRequiredProblem(address, { required: true }, words, 'BR'),
        );
        expect(postalCodeRequiredMet(address, { required: true, doubt }, 'BR')).toBe(postalCodeRequiredMet(address, { required: true }, 'BR'));
      }
    }
    expect(postalCodeRequiredProblem({ ...DOOR, postalCode: '0131' }, { required: true }, both, 'BR')?.message).toBe(words.missing);
  });
});

describe('noPostalCodeTicked', () => {
  it('counts the box only while the code is empty', () => {
    expect(noPostalCodeTicked({ postalCode: '' }, TICKED)).toBe(true);
    expect(noPostalCodeTicked({ postalCode: '01310-100' }, TICKED)).toBe(false);
    expect(noPostalCodeTicked({ postalCode: '' }, { ticked: false, stash: '' })).toBe(false);
    expect(noPostalCodeTicked({ postalCode: '' }, undefined)).toBe(false);
  });

  it('lets an incomplete code arriving untick the box, so the rule asks again', () => {
    expect(postalCodeRequiredMet({ postalCode: '0131' }, { required: true, noPostalCode: TICKED }, 'BR')).toBe(false);
  });
});

describe('tickNoPostalCode', () => {
  it('empties the code on a tick and keeps what was typed', () => {
    expect(tickNoPostalCode({ postalCode: '0131' }, true, null)).toEqual({
      patch: { postalCode: '' },
      choice: { ticked: true, stash: '0131' },
    });
  });

  it('gives the typed code back on an untick', () => {
    expect(tickNoPostalCode({ postalCode: '' }, false, { ticked: true, stash: '0131' })).toEqual({
      patch: { postalCode: '0131' },
      choice: { ticked: false, stash: '' },
    });
  });

  it('gives an empty code back when nothing was kept', () => {
    expect(tickNoPostalCode({ postalCode: '' }, false, null).patch).toEqual({ postalCode: '' });
  });
});

describe('addressQuestion — when the street search may ask', () => {
  const door = { ...EMPTY, street: 'Rua Sete', city: 'São Paulo', state: 'sp' };

  it('asks about a street and a town, the state upper-cased', () => {
    expect(addressQuestion(door, true)).toBe('Rua Sete|São Paulo|SP|');
  });

  it('asks about a street and a neighbourhood with no town', () => {
    expect(addressQuestion({ ...EMPTY, street: 'Rua Sete', neighborhood: 'Centro' }, true)).toBe('Rua Sete|||Centro');
  });

  it('never asks while inactive, over a typed code, for a short street or with no place', () => {
    expect(addressQuestion(door, false)).toBeNull();
    expect(addressQuestion({ ...door, postalCode: '0' }, true)).toBeNull();
    expect(addressQuestion({ ...door, street: 'Ru' }, true)).toBeNull();
    expect(addressQuestion({ ...EMPTY, street: 'Rua Sete' }, true)).toBeNull();
  });

  it('sends the town only with its state', () => {
    expect(streetQueryOf(door)).toEqual({ street: 'Rua Sete', city: 'São Paulo', state: 'SP' });
    expect(streetQueryOf({ ...door, state: '' })).toEqual({ street: 'Rua Sete' });
  });
});

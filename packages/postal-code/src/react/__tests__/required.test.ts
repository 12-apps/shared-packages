/**
 * The required rule as a form holds it, and when the street search may ask.
 */
import { describe, expect, it } from 'vitest';

import {
  noPostalCodeTicked,
  postalCodeRequiredMet,
  postalCodeRequiredProblem,
  tickNoPostalCode,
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

  it('lets an empty code on while "no postal code" is ticked', () => {
    expect(postalCodeRequiredMet({ postalCode: '' }, { required: true, noPostalCode: TICKED }, 'BR')).toBe(true);
    expect(postalCodeRequiredMet({ postalCode: '' }, { required: true, noPostalCode: null }, 'BR')).toBe(false);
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

/**
 * The street search's pure pieces: what an answer means to the form, which
 * lone code is taken without asking, how a candidate reads on one line and
 * what a pick writes.
 */
import { describe, expect, it } from 'vitest';

import type { PostalCodeCandidate } from '../../core/types';
import { candidateLine, candidatePatch, foundOf, readStreetSearch } from '../street-candidates';

const row = (patch: Partial<PostalCodeCandidate> = {}): PostalCodeCandidate => ({
  postalCode: '01310100',
  street: 'Rua Sete',
  stretch: null,
  neighborhood: 'Jardim Novo',
  city: 'São Paulo',
  state: 'SP',
  ...patch,
});

const found = (candidates: unknown[]) => ({ status: 'found', candidates, city: 'São Paulo', state: 'SP' });

describe('readStreetSearch', () => {
  it('reads an empty list as none and a list as many', () => {
    expect(readStreetSearch(found([]))).toEqual({ kind: 'none' });
    expect(readStreetSearch(found([row()]))).toEqual({ kind: 'many', candidates: [row()] });
  });

  it('reads a limited refusal as its own outcome, not a failure', () => {
    expect(readStreetSearch({ status: 'failed', reason: 'limited', city: null, state: null })).toEqual({ kind: 'limited' });
  });

  it.each(['timeout', 'http', 'network'] as const)('keeps a %s failure reason', (reason) => {
    expect(readStreetSearch({ status: 'failed', reason, city: null, state: null })).toEqual({ kind: 'failed', reason });
  });

  it.each([
    ['null', null],
    ['a string', 'found'],
    ['an unknown status', { status: 'maybe' }],
    ['an unknown reason', { status: 'failed', reason: 'gone' }],
    ['no list', { status: 'found' }],
    ['a row with no code', found([{ ...row(), postalCode: '' }])],
    ['a row with a number for a street', found([{ ...row(), street: 7 }])],
  ])('reads %s as a malformed failure', (_name, answer) => {
    expect(readStreetSearch(answer)).toEqual({ kind: 'failed', reason: 'malformed' });
  });
});

describe('foundOf — the lone code is taken only when it is the typed door', () => {
  it('takes one code of the typed street in the typed neighbourhood', () => {
    expect(foundOf(found([row()]), 'Rua Sete', 'Jardim Novo')).toEqual({ take: row() });
  });

  it('takes a town-wide code (no street)', () => {
    expect(foundOf(found([row({ street: null })]), 'Rua Sete', 'Jardim Novo')).toEqual({ take: row({ street: null }) });
  });

  it('takes it when either side names no neighbourhood', () => {
    expect(foundOf(found([row()]), 'Rua Sete', '')).toEqual({ take: row() });
    expect(foundOf(found([row({ neighborhood: null })]), 'Rua Sete', 'Centro')).toEqual({ take: row({ neighborhood: null }) });
  });

  it('lists a street the typed one is only the tail of', () => {
    const tail = row({ street: 'Rua Flor da Aurora' });
    expect(foundOf(found([tail]), 'Rua da Aurora', 'Jardim Novo')).toEqual({ kind: 'many', candidates: [tail] });
  });

  it('lists a street of another kind', () => {
    const other = row({ street: 'Travessa Sete' });
    expect(foundOf(found([other]), 'Rua Sete', 'Jardim Novo')).toEqual({ kind: 'many', candidates: [other] });
  });

  it('lists a code in another neighbourhood', () => {
    const away = row({ neighborhood: 'Vila Velha' });
    expect(foundOf(found([away]), 'Rua Sete', 'Jardim Novo')).toEqual({ kind: 'many', candidates: [away] });
  });

  it('lists several codes, even of the typed street', () => {
    const both = [row(), row({ postalCode: '01310200' })];
    expect(foundOf(found(both), 'Rua Sete', 'Jardim Novo')).toEqual({ kind: 'many', candidates: both });
  });
});

describe('candidateLine — one line per code', () => {
  it('reads code · street · neighbourhood · town/state', () => {
    expect(candidateLine(row(), 'BR')).toBe('01310-100 · Rua Sete · Jardim Novo · São Paulo/SP');
  });

  it('draws a plain stretch in one pair of parentheses', () => {
    expect(candidateLine(row({ stretch: 'até 500/501' }), 'BR')).toBe('01310-100 · Rua Sete (até 500/501) · Jardim Novo · São Paulo/SP');
  });

  it('draws a stretch the provider already wrapped with one pair, never two', () => {
    expect(candidateLine(row({ stretch: '(Jd S Maria)' }), 'BR')).toBe('01310-100 · Rua Sete (Jd S Maria) · Jardim Novo · São Paulo/SP');
  });

  it('draws no stretch for an empty pair', () => {
    expect(candidateLine(row({ stretch: '()' }), 'BR')).toBe('01310-100 · Rua Sete · Jardim Novo · São Paulo/SP');
  });

  it('leaves out what the candidate does not name', () => {
    expect(candidateLine(row({ street: null, neighborhood: null }), 'BR')).toBe('01310-100 · São Paulo/SP');
  });
});

describe('candidatePatch — what a pick writes', () => {
  const typed = { neighborhood: 'Jardim Novo', city: 'São Paulo', state: 'sp' };

  it('writes the masked code and nothing that already matches', () => {
    expect(candidatePatch(row(), typed, 'BR')).toEqual({ postalCode: '01310-100' });
  });

  it('writes a neighbourhood that differs', () => {
    expect(candidatePatch(row({ neighborhood: 'Vila Velha' }), typed, 'BR')).toEqual({
      postalCode: '01310-100',
      neighborhood: 'Vila Velha',
    });
  });

  it('keeps the typed neighbourhood when the candidate has none', () => {
    expect(candidatePatch(row({ neighborhood: null }), typed, 'BR')).toEqual({ postalCode: '01310-100' });
    expect(candidatePatch(row({ neighborhood: '  ' }), typed, 'BR')).toEqual({ postalCode: '01310-100' });
  });

  it('reads the same neighbourhood and town past accents and case', () => {
    const loose = { neighborhood: 'jardim novo', city: 'sao paulo', state: 'SP' };
    expect(candidatePatch(row(), loose, 'BR')).toEqual({ postalCode: '01310-100' });
  });

  it('writes the town and state where they differ', () => {
    expect(candidatePatch(row({ city: 'Osasco' }), { ...typed, city: '', state: '' }, 'BR')).toEqual({
      postalCode: '01310-100',
      city: 'Osasco',
      state: 'SP',
    });
  });
});

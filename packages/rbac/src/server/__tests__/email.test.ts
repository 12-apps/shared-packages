import { describe, expect, it } from 'vitest';

import { isEmailAddress } from '../email';

describe('isEmailAddress', () => {
  it('accepts ordinary addresses', () => {
    for (const email of ['ana@example.com', 'a.b+tag@mail.example.com.br', 'x@y.co', 'nome_sobrenome@loja-1.com']) {
      expect(isEmailAddress(email)).toBe(true);
    }
  });

  it('refuses what the old pattern refused', () => {
    for (const email of [
      '',
      'ana',
      'ana@',
      '@example.com',
      'ana@example',
      'ana@.com',
      'ana@example.',
      'ana@@example.com',
      'a@b@example.com',
      'ana maria@example.com',
      'ana@exa mple.com',
      'ana@example.com ',
      'ana\t@example.com',
    ]) {
      expect(isEmailAddress(email)).toBe(false);
    }
  });

  it('refuses an address over 254 characters', () => {
    expect(isEmailAddress(`${'a'.repeat(249)}@x.com`)).toBe(false);
    expect(isEmailAddress(`${'a'.repeat(248)}@x.com`)).toBe(true);
  });

  // A backtracking check takes minutes on this input; the timeout is the assertion.
  it('answers the CodeQL backtracking shape at once, and refuses it', { timeout: 1000 }, () => {
    const hostile = `!@!.${'!.'.repeat(50_000)}`;
    expect(isEmailAddress(hostile)).toBe(false);
    expect(isEmailAddress(`${hostile.slice(0, 201)} `)).toBe(false);
    expect(isEmailAddress(`${'!@!.'.repeat(60)}x`)).toBe(false);
  });
});

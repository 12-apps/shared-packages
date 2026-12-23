/**
 * The store panels' pure helpers (FUT-8349): where a refused store write is
 * drawn, and a store's code applied in place.
 */
import { describe, expect, it } from 'vitest';

import { applyPatch, storeProblemSpot } from '../network/screen/model';
import { PLACES } from './network-screen-fixtures';

const at = (path: string, code: Parameters<typeof storeProblemSpot>[0]['code']) => ({ path, code, message: 'm' });
const still = { moved: false, codeChanged: false };

describe('storeProblemSpot', () => {
  it('draws each field’s refusal at that field', () => {
    expect(storeProblemSpot(at('rows[0].name', 'invalid'), still)).toBe('name');
    expect(storeProblemSpot(at('rows[0].address', 'address-taken'), still)).toBe('address');
    expect(storeProblemSpot(at('rows[0].contactEmail', 'invalid'), still)).toBe('contact');
    expect(storeProblemSpot(at('rows[0].code', 'code-taken'), { moved: false, codeChanged: true })).toBe('code');
    expect(storeProblemSpot(at('rows[0].parentId', 'not-a-group'), still)).toBe('parent');
  });

  it('draws at "where it sits" what a move broke: the address, the unchanged code, a bad parent', () => {
    const moved = { moved: true, codeChanged: false };
    expect(storeProblemSpot(at('rows[0].address', 'address-taken'), moved)).toBe('parent');
    expect(storeProblemSpot(at('rows[0].code', 'code-taken'), moved)).toBe('parent');
    expect(storeProblemSpot(at('id', 'other-network'), moved)).toBe('parent');
  });

  it('keeps a code in use at the code when the code changed in the same move', () => {
    expect(storeProblemSpot(at('rows[0].code', 'code-taken'), { moved: true, codeChanged: true })).toBe('code');
  });

  it('draws a refusal of no field in the panel', () => {
    expect(storeProblemSpot(at('id', 'forbidden'), still)).toBe('panel');
    expect(storeProblemSpot(at('rows', 'invalid'), still)).toBe('panel');
  });
});

describe('applyPatch on a store', () => {
  it('sets and clears a code in place', () => {
    const set = applyPatch(PLACES, 'u1', { code: '021' });
    expect(set.find((place) => place.id === 'u1')?.code).toBe('021');
    const cleared = applyPatch(set, 'u2', { code: null });
    expect(cleared.find((place) => place.id === 'u2')?.code).toBeNull();
    expect(cleared.find((place) => place.id === 'u1')?.code).toBe('021');
  });
});

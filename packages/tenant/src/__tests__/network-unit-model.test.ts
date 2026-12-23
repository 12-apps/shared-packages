/**
 * The unit panels' pure helpers (FUT-8349): where a refused unit write is
 * drawn, and a unit's code applied in place.
 */
import { describe, expect, it } from 'vitest';

import { applyPatch, unitProblemSpot } from '../network/screen/model';
import { PLACES } from './network-screen-fixtures';

const at = (path: string, code: Parameters<typeof unitProblemSpot>[0]['code']) => ({ path, code, message: 'm' });
const still = { moved: false, codeChanged: false };

describe('unitProblemSpot', () => {
  it('draws each field’s refusal at that field', () => {
    expect(unitProblemSpot(at('rows[0].name', 'invalid'), still)).toBe('name');
    expect(unitProblemSpot(at('rows[0].address', 'address-taken'), still)).toBe('address');
    expect(unitProblemSpot(at('rows[0].contactEmail', 'invalid'), still)).toBe('contact');
    expect(unitProblemSpot(at('rows[0].code', 'code-taken'), { moved: false, codeChanged: true })).toBe('code');
    expect(unitProblemSpot(at('rows[0].parentId', 'not-a-group'), still)).toBe('parent');
  });

  it('draws at "where it sits" what a move broke: the address, the unchanged code, a bad parent', () => {
    const moved = { moved: true, codeChanged: false };
    expect(unitProblemSpot(at('rows[0].address', 'address-taken'), moved)).toBe('parent');
    expect(unitProblemSpot(at('rows[0].code', 'code-taken'), moved)).toBe('parent');
    expect(unitProblemSpot(at('id', 'other-network'), moved)).toBe('parent');
  });

  it('keeps a code in use at the code when the code changed in the same move', () => {
    expect(unitProblemSpot(at('rows[0].code', 'code-taken'), { moved: true, codeChanged: true })).toBe('code');
  });

  it('draws a refusal of no field in the panel', () => {
    expect(unitProblemSpot(at('id', 'forbidden'), still)).toBe('panel');
    expect(unitProblemSpot(at('rows', 'invalid'), still)).toBe('panel');
  });
});

describe('applyPatch on a unit', () => {
  it('sets and clears a code in place', () => {
    const set = applyPatch(PLACES, 'u1', { code: '021' });
    expect(set.find((place) => place.id === 'u1')?.code).toBe('021');
    const cleared = applyPatch(set, 'u2', { code: null });
    expect(cleared.find((place) => place.id === 'u2')?.code).toBeNull();
    expect(cleared.find((place) => place.id === 'u1')?.code).toBe('021');
  });
});

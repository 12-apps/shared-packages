/**
 * A live event applied to the places held (FUT-9278): the same list when it
 * changes nothing, a created place managed where its parent is, a place the
 * caller does not read dropped.
 */
import { describe, expect, it } from 'vitest';

import type { TenantNetworkLivePlace } from '../network/client-types';
import { applyLiveEvent } from '../network/screen/live';
import { PLACES } from './network-screen-fixtures';

const without = (id: string): TenantNetworkLivePlace => {
  const { parentId, kind, name, address, code } = PLACES.find((each) => each.id === id)!;
  return { id, parentId, kind, name, address, code };
};

describe('applyLiveEvent', () => {
  it('answers the same list for an echo, a resync, a far place and a delete of nothing held', () => {
    expect(applyLiveEvent(PLACES, { kind: 'place', place: without('u2') })).toBe(PLACES);
    expect(applyLiveEvent(PLACES, { kind: 'resync' })).toBe(PLACES);
    const far = { id: 'far', parentId: 'nowhere', kind: 'unit' as const, name: 'Far', address: 'far', code: null };
    expect(applyLiveEvent(PLACES, { kind: 'place', place: far })).toBe(PLACES);
    expect(applyLiveEvent(PLACES, { kind: 'deleted', ids: ['far'] })).toBe(PLACES);
  });

  it('adds a created place with its parent’s manage', () => {
    const readOnly = PLACES.map((each) => (each.id === 'leaf' ? { ...each, canManage: false } : each));
    const made = { id: 'g', parentId: 'leaf', kind: 'group' as const, name: 'G', address: 'g', code: null };
    expect(applyLiveEvent(readOnly, { kind: 'place', place: made }).find((each) => each.id === 'g')).toEqual({ ...made, canManage: false });
  });

  it('keeps a held place’s manage when it changes', () => {
    const next = applyLiveEvent(PLACES, { kind: 'place', place: { ...without('u1'), name: 'One', parentId: 'leaf' } });
    expect(next.find((each) => each.id === 'u1')).toMatchObject({ name: 'One', parentId: 'leaf', canManage: true });
  });

  it('renames a top place, which has no parent to move under', () => {
    const next = applyLiveEvent(PLACES, { kind: 'place', place: { ...without('net'), name: 'Net 2' } });
    expect(next.find((each) => each.id === 'net')).toMatchObject({ name: 'Net 2', parentId: null });
  });

  it('removes a place moved out of what is held, and a deleted one, with what is below', () => {
    const moved = applyLiveEvent(PLACES, { kind: 'place', place: { ...without('north'), parentId: 'nowhere' } });
    expect(moved.map((each) => each.id)).toEqual(['net', 'empty', 'leaf', 'u3', 'empty-in']);
    const deleted = applyLiveEvent(PLACES, { kind: 'deleted', ids: ['empty', 'far'] });
    expect(deleted.map((each) => each.id)).not.toContain('empty-in');
  });
});

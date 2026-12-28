/**
 * A live event applied to the places held (FUT-9278): the same list when it
 * changes nothing, a created place managed where its parent is, a place the
 * caller does not read dropped.
 */
import { describe, expect, it } from 'vitest';

import type { TenantNetworkLivePlace } from '../network/client-types';
import { applyLiveEvent, comesIntoReach } from '../network/screen/live';
import { PLACES } from './network-screen-fixtures';

const without = (id: string): TenantNetworkLivePlace => {
  const { parentId, kind, name, address, code } = PLACES.find((each) => each.id === id)!;
  return { id, parentId, kind, name, address, code };
};

describe('comesIntoReach', () => {
  const back = { ...without('north-a'), id: 'back' };
  const held = PLACES.filter((each) => each.id !== 'north-a' && each.id !== 'u2');

  it('is true for a place not held arriving under a held parent, not created', () => {
    expect(comesIntoReach(held, { kind: 'place', place: without('north-a') })).toBe(true);
    expect(comesIntoReach(held, { kind: 'place', place: back, created: false })).toBe(true);
  });

  it('is false for a creation, a held place, a far place, a top place and any other event', () => {
    expect(comesIntoReach(held, { kind: 'place', place: back, created: true })).toBe(false);
    expect(comesIntoReach(PLACES, { kind: 'place', place: without('north-a') })).toBe(false);
    expect(comesIntoReach(held, { kind: 'place', place: { ...back, parentId: 'nowhere' } })).toBe(false);
    expect(comesIntoReach(held, { kind: 'place', place: { ...back, parentId: null } })).toBe(false);
    expect(comesIntoReach(held, { kind: 'resync' })).toBe(false);
    expect(comesIntoReach(held, { kind: 'deleted', ids: ['back'] })).toBe(false);
  });
});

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

  it('keeps a renamed place’s manage, and gives a moved one and all below it the new parent’s', () => {
    const readOnly = PLACES.map((each) => (each.id === 'leaf' ? { ...each, canManage: false } : each));
    const renamed = applyLiveEvent(readOnly, { kind: 'place', place: { ...without('u1'), name: 'One' } });
    expect(renamed.find((each) => each.id === 'u1')).toMatchObject({ name: 'One', parentId: 'north', canManage: true });
    const moved = applyLiveEvent(readOnly, { kind: 'place', place: { ...without('north'), parentId: 'leaf' } });
    const below = moved.filter((each) => ['north', 'u1', 'north-a', 'u2'].includes(each.id));
    expect(below.map((each) => [each.id, each.canManage])).toEqual([
      ['north', false],
      ['u1', false],
      ['north-a', false],
      ['u2', false],
    ]);
    expect(moved.find((each) => each.id === 'u3')).toMatchObject({ canManage: true });
  });

  it('renames a held place whose parent is not held and did not change, keeping all below it', () => {
    const granted = PLACES.filter((each) => ['north', 'u1', 'north-a', 'u2'].includes(each.id));
    const next = applyLiveEvent(granted, { kind: 'place', place: { ...without('north'), name: 'North 2' } });
    expect(next.map((each) => each.id)).toEqual(['north', 'u1', 'north-a', 'u2']);
    expect(next.find((each) => each.id === 'north')).toMatchObject({ name: 'North 2', parentId: 'net' });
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

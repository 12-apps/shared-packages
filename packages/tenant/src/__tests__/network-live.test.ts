/**
 * A live event applied to the places held (FUT-9278): the same list when it
 * changes nothing, a created place managed where its parent is, a place the
 * caller does not read dropped, and a quiet read asked for whenever the event
 * alone cannot tell the whole change (never a guess).
 */
import { describe, expect, it } from 'vitest';

import type { TenantNetworkLivePlace, TenantNetworkTreePlace } from '../network/client-types';
import { applyLiveEvent, applyLiveEvents } from '../network/screen/live';
import { PLACES } from './network-screen-fixtures';

const without = (id: string): TenantNetworkLivePlace => {
  const { parentId, kind, name, address, code } = PLACES.find((each) => each.id === id)!;
  return { id, parentId, kind, name, address, code };
};
const ids = (places: readonly TenantNetworkTreePlace[]): string[] => places.map((each) => each.id);
const manage = (places: readonly TenantNetworkTreePlace[], wanted: readonly string[]): [string, boolean][] =>
  places.filter((each) => wanted.includes(each.id)).map((each) => [each.id, each.canManage]);
const northBelow = (): string[] => ['north', 'u1', 'north-a', 'u2'];

describe('applyLiveEvent: what needs no read', () => {
  it('answers the same list for an echo, a far place and a delete of nothing held', () => {
    expect(applyLiveEvent(PLACES, { kind: 'place', place: without('u2') })).toEqual({ places: PLACES, resync: false });
    const far = {
      id: 'far',
      parentId: 'nowhere',
      kind: 'unit' as const,
      name: 'Far',
      address: 'far',
      code: null,
    };
    expect(applyLiveEvent(PLACES, { kind: 'place', place: far })).toEqual({
      places: PLACES,
      resync: false,
    });
    expect(applyLiveEvent(PLACES, { kind: 'deleted', ids: ['far'] }).places).toBe(PLACES);
  });

  it('adds a created place with its parent’s manage and asks for no read', () => {
    const readOnly = PLACES.map((each) => (each.id === 'leaf' ? { ...each, canManage: false } : each));
    const made = {
      id: 'g',
      parentId: 'leaf',
      kind: 'group' as const,
      name: 'G',
      address: 'g',
      code: null,
    };
    const applied = applyLiveEvent(readOnly, {
      kind: 'place',
      place: made,
      created: true,
    });
    expect(applied.resync).toBe(false);
    expect(applied.places.find((each) => each.id === 'g')).toEqual({
      ...made,
      canManage: false,
    });
  });

  it('renames a held place in place, keeping its manage', () => {
    const readOnly = PLACES.map((each) => (each.id === 'u1' ? { ...each, canManage: false } : each));
    const applied = applyLiveEvent(readOnly, {
      kind: 'place',
      place: { ...without('u1'), name: 'One' },
    });
    expect(applied.resync).toBe(false);
    expect(applied.places.find((each) => each.id === 'u1')).toMatchObject({
      name: 'One',
      parentId: 'north',
      canManage: false,
    });
  });

  it('renames a held place whose parent is not held and did not change, keeping all below it', () => {
    const granted = PLACES.filter((each) => northBelow().includes(each.id));
    const applied = applyLiveEvent(granted, {
      kind: 'place',
      place: { ...without('north'), name: 'North 2' },
    });
    expect(applied.resync).toBe(false);
    expect(ids(applied.places)).toEqual(northBelow());
    expect(applied.places.find((each) => each.id === 'north')).toMatchObject({
      name: 'North 2',
      parentId: 'net',
    });
  });

  it('renames a top place, which has no parent to move under', () => {
    const applied = applyLiveEvent(PLACES, {
      kind: 'place',
      place: { ...without('net'), name: 'Net 2' },
    });
    expect(applied.places.find((each) => each.id === 'net')).toMatchObject({
      name: 'Net 2',
      parentId: null,
    });
  });

  it('gives a place moved under a managing parent, and all below it, manage', () => {
    const readOnly = PLACES.map((each) => (northBelow().includes(each.id) ? { ...each, canManage: false } : each));
    const applied = applyLiveEvent(readOnly, {
      kind: 'place',
      place: { ...without('north'), parentId: 'leaf' },
    });
    expect(applied.resync).toBe(false);
    expect(manage(applied.places, northBelow())).toEqual(northBelow().map((id) => [id, true]));
    expect(applied.places.find((each) => each.id === 'north')).toMatchObject({
      parentId: 'leaf',
    });
  });

  it('removes a deleted place, with what is below', () => {
    const deleted = applyLiveEvent(PLACES, {
      kind: 'deleted',
      ids: ['empty', 'far'],
    });
    expect(deleted.resync).toBe(false);
    expect(ids(deleted.places)).not.toContain('empty-in');
  });
});

describe('applyLiveEvent: what asks for a quiet read', () => {
  it('removes a place whose held parent it left for one not held, with what is below, and reads again', () => {
    const moved = applyLiveEvent(PLACES, {
      kind: 'place',
      place: { ...without('north'), parentId: 'nowhere' },
    });
    expect(moved.resync).toBe(true);
    expect(ids(moved.places)).toEqual(['net', 'empty', 'leaf', 'u3', 'empty-in']);
  });

  it('a place read by its own grant, moved from a held parent to one not held, is read again (c3-1)', () => {
    const own = PLACES.filter((each) => northBelow().includes(each.id)).map((each) => ({
      ...each,
      canManage: each.id === 'north-a' || each.id === 'u2',
    }));
    const applied = applyLiveEvent(own, {
      kind: 'place',
      place: { ...without('north-a'), parentId: 'leaf' },
    });
    expect(applied.resync).toBe(true);
    expect(ids(applied.places)).toEqual(['north', 'u1']);
  });

  it('a resync', () => {
    expect(applyLiveEvent(PLACES, { kind: 'resync' })).toEqual({
      places: PLACES,
      resync: true,
    });
  });

  it('a place not held arriving under a held parent, not created, added with its parent’s manage', () => {
    const held = PLACES.filter((each) => each.id !== 'north-a' && each.id !== 'u2');
    const applied = applyLiveEvent(held, {
      kind: 'place',
      place: without('north-a'),
    });
    expect(applied.resync).toBe(true);
    expect(applied.places.find((each) => each.id === 'north-a')).toMatchObject({
      parentId: 'north',
      canManage: true,
    });
    expect(
      applyLiveEvent(held, {
        kind: 'place',
        place: without('north-a'),
        created: false,
      }).resync,
    ).toBe(true);
  });

  it('a place managed by its own grant moved under a read-only parent: each place keeps its own manage', () => {
    const own = PLACES.map((each) => ({
      ...each,
      canManage: each.id === 'north-a' || each.id === 'u2',
    }));
    const applied = applyLiveEvent(own, {
      kind: 'place',
      place: { ...without('north-a'), parentId: 'leaf' },
    });
    expect(applied.resync).toBe(true);
    expect(applied.places.find((each) => each.id === 'north-a')).toMatchObject({
      parentId: 'leaf',
      canManage: true,
    });
    expect(manage(applied.places, ['north-a', 'u2', 'leaf'])).toEqual([
      ['leaf', false],
      ['north-a', true],
      ['u2', true],
    ]);
  });

  it('a granted top moved under another parent not held stays, with all below it', () => {
    const granted = PLACES.filter((each) => northBelow().includes(each.id));
    const applied = applyLiveEvent(granted, {
      kind: 'place',
      place: { ...without('north'), parentId: 'other-unheld' },
    });
    expect(applied.resync).toBe(true);
    expect(ids(applied.places)).toEqual(northBelow());
    expect(applied.places.find((each) => each.id === 'north')).toMatchObject({
      parentId: 'other-unheld',
      canManage: true,
    });
  });
});

describe('applyLiveEvents', () => {
  it('keeps the read an early event asked for when a later event in the batch asks for none', () => {
    const applied = applyLiveEvents(PLACES, [{ kind: 'resync' }, { kind: 'place', place: { ...without('u1'), name: 'One' } }]);
    expect(applied.resync).toBe(true);
    expect(applied.places.find((each) => each.id === 'u1')?.name).toBe('One');
  });

  it('a move out and back in one batch keeps the group and asks for the read that brings back what was below it', () => {
    const out = { ...without('north-a'), parentId: 'elsewhere' };
    const applied = applyLiveEvents(PLACES, [
      { kind: 'place', place: out },
      { kind: 'place', place: without('north-a') },
    ]);
    expect(applied.resync).toBe(true);
    expect(ids(applied.places)).toContain('north-a');
    expect(ids(applied.places)).not.toContain('u2');
  });

  it('asks for no read when no event does, and answers the same list for no event', () => {
    const applied = applyLiveEvents(PLACES, [
      { kind: 'place', place: { ...without('u1'), name: 'One' } },
      { kind: 'deleted', ids: ['u3'] },
    ]);
    expect(applied.resync).toBe(false);
    expect(ids(applied.places)).not.toContain('u3');
    expect(applyLiveEvents(PLACES, [])).toEqual({
      places: PLACES,
      resync: false,
    });
  });
});

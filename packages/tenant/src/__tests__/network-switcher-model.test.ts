/**
 * The switcher's pure half (FUT-8360): the recent list, the search over every
 * place at any depth with its path, the recent places still reachable, the
 * "few places" rule and when there is nothing to switch between.
 */
import { describe, expect, it } from 'vitest';

import type { TenantNetworkTreePlace } from '../network/react';
import { rememberPlace } from '../network/react';
import { buildTree } from '../network/screen/model';
import {
  foldText,
  isFew,
  nothingToSwitch,
  recentEntries,
  searchEntries,
  switcherEntries,
} from '../network/screen/switcher-model';
import { PLACES } from './network-screen-fixtures';

const place = (id: string, parentId: string | null, kind: TenantNetworkTreePlace['kind'], name: string): TenantNetworkTreePlace => ({
  id,
  parentId,
  kind,
  name,
  address: `addr-${id}`,
  code: null,
  canManage: false,
});

/** Two groups each holding a unit named "Centro", and two more units: five in all. */
const WIDE: readonly TenantNetworkTreePlace[] = [
  place('net', null, 'network', 'Net'),
  place('south', 'net', 'group', 'South'),
  place('east', 'net', 'group', 'East'),
  place('deep', 'south', 'group', 'Deep'),
  place('c1', 'deep', 'unit', 'Centro'),
  place('c2', 'east', 'unit', 'Centro'),
  place('j', 'east', 'unit', 'Jardim São José'),
  place('x', 'net', 'unit', 'Extra'),
  place('y', 'south', 'unit', 'Yard'),
];

describe('rememberPlace', () => {
  it('puts the opened place first, keeps the rest in order without a repeat, and keeps three', () => {
    expect(rememberPlace([], 'a')).toEqual(['a']);
    expect(rememberPlace(['a', 'b', 'c'], 'd')).toEqual(['d', 'a', 'b']);
    expect(rememberPlace(['a', 'b', 'c'], 'b')).toEqual(['b', 'a', 'c']);
    expect(rememberPlace(['a', 'b'], 'a')).toEqual(['a', 'b']);
    expect(rememberPlace(['a', 'b', 'c'], 'e', 2)).toEqual(['e', 'a']);
  });
});

describe('the search', () => {
  const entries = switcherEntries(buildTree(WIDE), [{ id: 'out', name: 'Centro Velho' }]);

  it('finds units and groups at any depth, accents and case aside, each with its path without the network', () => {
    const hits = searchEntries(entries, 'CENTRO');
    expect(hits.map((hit) => [hit.choice.id, hit.path.join(' · ')])).toEqual([
      ['c1', 'South · Deep'],
      ['c2', 'East'],
      ['out', ''],
    ]);
    expect(hits.find((hit) => hit.choice.id === 'out')?.choice.outside).toBe(true);
    expect(searchEntries(entries, 'sao jose').map((hit) => hit.choice.id)).toEqual(['j']);
    expect(searchEntries(entries, 'dee').map((hit) => [hit.choice.id, hit.choice.kind])).toEqual([['deep', 'group']]);
  });

  it('finds nothing for an empty text, a network name or a name no place has', () => {
    expect(searchEntries(entries, '   ')).toEqual([]);
    expect(searchEntries(entries, 'Net')).toEqual([]);
    expect(searchEntries(entries, 'zzz')).toEqual([]);
    expect(foldText('  Jardim   SÃO  ')).toBe('jardim sao');
  });

  it('lists a place outside once, and not when the tree has it already', () => {
    const doubled = switcherEntries(buildTree(WIDE), [
      { id: 'x', name: 'Extra' },
      { id: 'o', name: 'O' },
      { id: 'o', name: 'O' },
    ]);
    expect(doubled.filter((entry) => entry.choice.outside).map((entry) => entry.choice.id)).toEqual(['o']);
  });
});

describe('the recent places', () => {
  const entries = switcherEntries(buildTree(WIDE), [{ id: 'out', name: 'Out' }]);

  it('keeps the order given, drops the ones the person can no longer reach, and shows three', () => {
    expect(recentEntries(entries, ['gone', 'j', 'out', 'j', 'south', 'x']).map((entry) => entry.choice.id)).toEqual([
      'j',
      'out',
      'south',
    ]);
    expect(recentEntries(entries, [])).toEqual([]);
  });
});

describe('few places, and nothing to switch between', () => {
  it('calls three units or fewer few, and more not', () => {
    expect(isFew(buildTree(PLACES))).toBe(true);
    expect(isFew(buildTree(WIDE))).toBe(false);
    expect(isFew([])).toBe(false);
  });

  it('has nothing to switch between with no network and one place outside or none', () => {
    expect(nothingToSwitch([], [])).toBe(true);
    expect(nothingToSwitch([], [{ id: 'a', name: 'A' }])).toBe(true);
    expect(nothingToSwitch([], [{ id: 'a', name: 'A' }, { id: 'a', name: 'A' }])).toBe(true);
    expect(nothingToSwitch([], [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }])).toBe(false);
    expect(nothingToSwitch(buildTree(PLACES), [])).toBe(false);
  });
});

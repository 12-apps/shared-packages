import { describe, expect, it } from 'vitest';

import {
  DEFAULT_ROLE_LEVEL,
  checkRoleWriteAuthority,
  holdersOutsideLevel,
  isRoleLevel,
  levelFitsPlace,
  placeWithin,
  roleNameTaken,
  validatePlaceGrant,
} from '../role-levels';

// A network: root R, group G (org:G under org:R), stores S1 and S2 in G, S3 directly in R.
const PARENT: Record<string, string> = {
  S1: 'org:G',
  S2: 'org:G',
  S3: 'org:R',
  'org:G': 'org:R',
};
const scopeParent = (scope: string): string | null => PARENT[scope] ?? null;

describe('role levels', () => {
  it('knows the three levels and defaults to every_store', () => {
    expect(DEFAULT_ROLE_LEVEL).toBe('every_store');
    expect(isRoleLevel('every_store')).toBe(true);
    expect(isRoleLevel('management')).toBe(true);
    expect(isRoleLevel('one_store')).toBe(true);
    expect(isRoleLevel('EVERY_STORE')).toBe(false);
    expect(isRoleLevel(undefined)).toBe(false);
  });
});

describe('levelFitsPlace — the level decides where a role exists', () => {
  it('every_store fits a store, a group and the root', () => {
    expect(levelFitsPlace('every_store', { isLeaf: true, ownerIsPlace: false })).toBe(true);
    expect(levelFitsPlace('every_store', { isLeaf: false, ownerIsPlace: false })).toBe(true);
  });

  it('management fits only the network and its groups, never a store', () => {
    expect(levelFitsPlace('management', { isLeaf: false, ownerIsPlace: false })).toBe(true);
    expect(levelFitsPlace('management', { isLeaf: true, ownerIsPlace: false })).toBe(false);
    expect(levelFitsPlace('management', { isLeaf: true, ownerIsPlace: true })).toBe(false);
  });

  it('one_store fits only its own store', () => {
    expect(levelFitsPlace('one_store', { isLeaf: true, ownerIsPlace: true })).toBe(true);
    expect(levelFitsPlace('one_store', { isLeaf: true, ownerIsPlace: false })).toBe(false);
    expect(levelFitsPlace('one_store', { isLeaf: false, ownerIsPlace: true })).toBe(false);
    expect(levelFitsPlace('one_store', { isLeaf: false, ownerIsPlace: false })).toBe(false);
  });
});

describe('placeWithin — no reach upward or sideways', () => {
  it('a place is within itself and within each ancestor', () => {
    expect(placeWithin('S1', 'S1', scopeParent)).toBe(true);
    expect(placeWithin('S1', 'org:G', scopeParent)).toBe(true);
    expect(placeWithin('S1', 'org:R', scopeParent)).toBe(true);
    expect(placeWithin('org:G', 'org:R', scopeParent)).toBe(true);
  });

  it('is never within a descendant (upward) or a sibling (sideways)', () => {
    expect(placeWithin('org:G', 'S1', scopeParent)).toBe(false);
    expect(placeWithin('org:R', 'org:G', scopeParent)).toBe(false);
    expect(placeWithin('S2', 'S1', scopeParent)).toBe(false);
    expect(placeWithin('S3', 'org:G', scopeParent)).toBe(false);
  });

  it('org:X is not X: holding a store does not reach its org scope, nor the reverse', () => {
    expect(placeWithin('org:S1', 'S1', scopeParent)).toBe(false);
    expect(placeWithin('S1', 'org:S1', scopeParent)).toBe(false);
  });

  it('survives a cycle in the parent walk', () => {
    const loop = (scope: string): string | null => (scope === 'org:A' ? 'org:B' : 'org:A');
    expect(placeWithin('org:A', 'org:C', loop)).toBe(false);
  });
});

describe('validatePlaceGrant — a grant at a place', () => {
  const base = {
    roleName: 'Gerente',
    level: 'every_store' as const,
    place: { isLeaf: false, ownerIsPlace: false },
    granterReaches: true,
    granterIsOwner: false,
    ownerRoles: ['Proprietário'],
  };

  it('allows an every_store role at a group the granter reaches', () => {
    expect(validatePlaceGrant(base)).toEqual({ ok: true });
  });

  it('refuses a place the granter does not reach (PLACE_CEILING)', () => {
    const result = validatePlaceGrant({ ...base, granterReaches: false });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.reason).toMatch(/^PLACE_CEILING/);
  });

  it('refuses Proprietário from anyone but an owner, and allows it from an owner', () => {
    const refused = validatePlaceGrant({ ...base, roleName: 'Proprietário' });
    expect(!refused.ok && refused.reason).toMatch(/^OWNER_PROTECTED/);
    expect(
      validatePlaceGrant({ ...base, roleName: 'Proprietário', granterIsOwner: true }),
    ).toEqual({ ok: true });
  });

  it('refuses a management role at a store (SCOPE_CEILING)', () => {
    const result = validatePlaceGrant({
      ...base,
      level: 'management',
      place: { isLeaf: true, ownerIsPlace: false },
    });
    expect(!result.ok && result.reason).toMatch(/^SCOPE_CEILING/);
  });

  it('refuses a one_store role above a store and at another store', () => {
    const atGroup = validatePlaceGrant({ ...base, level: 'one_store' });
    expect(!atGroup.ok && atGroup.reason).toMatch(/^SCOPE_CEILING/);
    const elsewhere = validatePlaceGrant({
      ...base,
      level: 'one_store',
      place: { isLeaf: true, ownerIsPlace: false },
    });
    expect(!elsewhere.ok && elsewhere.reason).toMatch(/^SCOPE_CEILING/);
  });

  it('checks the place before the owner rule, so a reach refusal is never masked', () => {
    const result = validatePlaceGrant({
      ...base,
      roleName: 'Proprietário',
      granterReaches: false,
    });
    expect(!result.ok && result.reason).toMatch(/^PLACE_CEILING/);
  });
});

describe('checkRoleWriteAuthority — R-P3 and R-P9', () => {
  it('the root writes roles of every level', () => {
    for (const level of ['every_store', 'management'] as const) {
      expect(
        checkRoleWriteAuthority({ writer: 'root', level, owner: 'root', ownerReachable: true }),
      ).toEqual({ ok: true });
    }
    expect(
      checkRoleWriteAuthority({
        writer: 'root',
        level: 'one_store',
        owner: 'store',
        ownerReachable: true,
      }),
    ).toEqual({ ok: true });
  });

  it('a group writes only one_store roles of a store of the group', () => {
    expect(
      checkRoleWriteAuthority({
        writer: 'group',
        level: 'one_store',
        owner: 'store',
        ownerReachable: true,
      }),
    ).toEqual({ ok: true });
    expect(
      checkRoleWriteAuthority({
        writer: 'group',
        level: 'one_store',
        owner: 'store',
        ownerReachable: false,
      }),
    ).toEqual({ ok: false, code: 'ROOT_ONLY' });
    for (const level of ['every_store', 'management'] as const) {
      expect(
        checkRoleWriteAuthority({ writer: 'group', level, owner: 'root', ownerReachable: true }),
      ).toEqual({ ok: false, code: 'ROOT_ONLY' });
    }
  });

  it('a store writes only its own one_store roles and is refused the network role', () => {
    expect(
      checkRoleWriteAuthority({
        writer: 'store',
        level: 'one_store',
        owner: 'store',
        ownerReachable: true,
      }),
    ).toEqual({ ok: true });
    expect(
      checkRoleWriteAuthority({
        writer: 'store',
        level: 'every_store',
        owner: 'root',
        ownerReachable: false,
      }),
    ).toEqual({ ok: false, code: 'NETWORK_ROLE' });
    expect(
      checkRoleWriteAuthority({
        writer: 'store',
        level: 'every_store',
        owner: 'store',
        ownerReachable: true,
      }),
    ).toEqual({ ok: false, code: 'LEVEL_OWNER' });
  });

  it('a level must match its owner: one_store is a store, the others the root', () => {
    expect(
      checkRoleWriteAuthority({
        writer: 'root',
        level: 'one_store',
        owner: 'root',
        ownerReachable: true,
      }),
    ).toEqual({ ok: false, code: 'LEVEL_OWNER' });
    expect(
      checkRoleWriteAuthority({
        writer: 'root',
        level: 'management',
        owner: 'store',
        ownerReachable: true,
      }),
    ).toEqual({ ok: false, code: 'LEVEL_OWNER' });
  });
});

describe('roleNameTaken — R-P4', () => {
  const root = (name: string, level: 'every_store' | 'management' = 'every_store') => ({
    name,
    level,
    ownerIsRoot: true,
    sameOwner: true,
  });
  const store = (name: string, sameOwner = false) => ({
    name,
    level: 'one_store' as const,
    ownerIsRoot: false,
    sameOwner,
  });

  it('a name is taken at the same place whatever the capitals', () => {
    expect(
      roleNameTaken({ name: 'caixa', level: 'every_store', ownerIsRoot: true }, [root('Caixa')]),
    ).toBe(true);
  });

  it('an every_store role may not take a store role name', () => {
    expect(
      roleNameTaken({ name: 'Caixa', level: 'every_store', ownerIsRoot: true }, [store('CAIXA')]),
    ).toBe(true);
  });

  it('a store role may not take an every_store role name', () => {
    expect(
      roleNameTaken({ name: 'Caixa', level: 'one_store', ownerIsRoot: false }, [
        { ...root('caixa'), sameOwner: false },
      ]),
    ).toBe(true);
  });

  it('two stores may each have a role with the same name', () => {
    expect(
      roleNameTaken({ name: 'Caixa', level: 'one_store', ownerIsRoot: false }, [store('Caixa')]),
    ).toBe(false);
  });

  it('a management role does not collide with a store role, nor a store role with it', () => {
    expect(
      roleNameTaken({ name: 'Supervisor', level: 'management', ownerIsRoot: true }, [
        store('Supervisor'),
      ]),
    ).toBe(false);
    expect(
      roleNameTaken({ name: 'Supervisor', level: 'one_store', ownerIsRoot: false }, [
        { ...root('Supervisor', 'management'), sameOwner: false },
      ]),
    ).toBe(false);
  });
});

describe('holdersOutsideLevel — E-P1', () => {
  const holders = [
    { label: 'Ana', isLeaf: true, ownerIsPlace: true },
    { label: 'Bia', isLeaf: true, ownerIsPlace: false },
    { label: 'Caio', isLeaf: false, ownerIsPlace: false },
    { label: 'convite@exemplo.com', isLeaf: true, ownerIsPlace: false },
  ];

  it('every_store leaves no one outside', () => {
    expect(holdersOutsideLevel('every_store', holders)).toEqual([]);
  });

  it('management leaves every store holder outside, pending invites included', () => {
    expect(holdersOutsideLevel('management', holders)).toEqual([
      'Ana',
      'Bia',
      'convite@exemplo.com',
    ]);
  });

  it('one_store leaves the holders at other places outside', () => {
    expect(holdersOutsideLevel('one_store', holders)).toEqual([
      'Bia',
      'Caio',
      'convite@exemplo.com',
    ]);
  });

  it('names each holder once', () => {
    expect(
      holdersOutsideLevel('management', [
        { label: 'Ana', isLeaf: true, ownerIsPlace: true },
        { label: 'Ana', isLeaf: true, ownerIsPlace: false },
      ]),
    ).toEqual(['Ana']);
  });
});

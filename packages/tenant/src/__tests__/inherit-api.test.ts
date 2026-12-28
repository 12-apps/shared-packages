import { describe, expect, it } from 'vitest';

import {
  TENANT_INHERITANCE_PORT_METHODS,
  TenantInheritanceError,
  createTenantInheritance,
  validateInheritance,
  type ItemSource,
  type PlacedSwitch,
  type PlacedValue,
  type TenantInheritancePort,
} from '../inherit';
import { TenantConfigError } from '../index';
import type { TenantTreeNode } from '../port';
import { createApiTenant } from '../server';
import { createTenantTree, type TenantTreePort } from '../tree';
import { serverConfig, type FakeTx } from './fixtures';

/**
 * The port-backed half: an in-memory host keeps items, values and switches
 * and counts each call, so "one read" and "the caller's transaction" are
 * asserted rather than assumed.
 *
 *   top ── east ── north ── one
 *      │       └── two
 *      └── three
 */
const NODES: TenantTreeNode[] = [
  { id: 'top', parentId: null, path: '/top/' },
  { id: 'east', parentId: 'top', path: '/top/east/' },
  { id: 'north', parentId: 'east', path: '/top/east/north/' },
  { id: 'one', parentId: 'north', path: '/top/east/north/one/' },
  { id: 'two', parentId: 'east', path: '/top/east/two/' },
  { id: 'three', parentId: 'top', path: '/top/three/' },
];
const TX: FakeTx = { label: 'caller-tx' } as FakeTx;
const RULES = {
  fields: ['title', 'amount'],
  switches: { changeAmount: true, changeTitle: false },
  gates: { amount: 'changeAmount', title: 'changeTitle' },
};

function treePort(calls: string[] = []): TenantTreePort<FakeTx> {
  const byId = new Map(NODES.map((n) => [n.id, n]));
  return {
    treeNode: async (id) => byId.get(id) ?? null,
    treeAncestors: async (id) => {
      const ids = new Set(byId.get(id)?.path.slice(1, -1).split('/') ?? []);
      return NODES.filter((n) => ids.has(n.id));
    },
    treeDescendants: async (id) => {
      calls.push('treeDescendants');
      const top = byId.get(id);
      return top ? NODES.filter((n) => n.path.startsWith(top.path)) : [];
    },
    moveSubtree: async () => 0,
  };
}

function memoryHost(
  source: ItemSource = { sourceId: 'top', offeredAt: null, locked: [] },
  placed: PlacedSwitch[] = [],
  answer?: TenantInheritancePort<unknown, FakeTx>['switchesAt'],
) {
  const items = new Map<string, ItemSource>([['a', source]]);
  const values = new Map<string, PlacedValue<unknown>>(
    [
      { placeId: 'top', field: 'title', value: 'Plain' },
      { placeId: 'top', field: 'amount', value: 100 },
    ].map((v) => [`${v.placeId}|${v.field}`, v]),
  );
  const switches = new Map(placed.map((p) => [`${p.placeId}|${p.switchId}`, p]));
  const calls: string[] = [];
  const txs: unknown[] = [];
  const port: TenantInheritancePort<unknown, FakeTx> = {
    itemSource: async (itemId) => {
      calls.push('itemSource');
      return items.get(itemId) ?? null;
    },
    itemValues: async () => {
      calls.push('itemValues');
      return [...values.values()].map((v) => ({ ...v }));
    },
    switchesAt: async (placeIds, tx) => {
      calls.push('switchesAt');
      if (answer) return answer(placeIds, tx);
      return [...switches.values()].filter((s) => placeIds.includes(s.placeId));
    },
    setValue: async (_itemId, placeId, field, value, tx) => {
      calls.push('setValue');
      txs.push(tx);
      values.set(`${placeId}|${field}`, { placeId, field, value });
    },
    dropValue: async (_itemId, placeId, field, tx) => {
      calls.push('dropValue');
      txs.push(tx);
      return values.delete(`${placeId}|${field}`);
    },
  };
  const inheritance = createTenantInheritance({ ...RULES, tree: createTenantTree(treePort(calls)), port });
  const setSwitch = (p: PlacedSwitch) => switches.set(`${p.placeId}|${p.switchId}`, p);
  return { inheritance, port, calls, txs, setSwitch };
}

describe('createTenantInheritance', () => {
  it('follow, override and back to following through the port, on the caller transaction', async () => {
    const host = memoryHost();
    const inh = host.inheritance;
    expect((await inh.resolve('a', 'two')).fields.amount).toMatchObject({ value: 100, following: true });

    await inh.set('a', 'two', 'amount', 120, TX);
    expect((await inh.resolve('a', 'two')).fields.amount).toMatchObject({ value: 120, from: 'two', following: false });
    expect((await inh.resolve('a', 'one')).fields.amount).toMatchObject({ value: 100, from: 'top' });

    const mark = host.calls.length;
    expect(await inh.follow('a', 'two', 'amount', TX)).toBe(true);
    expect(await inh.follow('a', 'two', 'amount', TX)).toBe(false);
    expect(host.calls.slice(mark).filter((c) => c === 'dropValue')).toHaveLength(2);
    expect((await inh.resolve('a', 'two')).fields.amount).toMatchObject({ value: 100, following: true });
    expect(host.txs).toEqual([TX, TX, TX]);
  });

  it('reads each thing once per resolve', async () => {
    const host = memoryHost();
    await host.inheritance.resolve('a', 'one');
    expect([...host.calls].sort()).toEqual(['itemSource', 'itemValues', 'switchesAt']);
  });

  it('switches: the nearest place wins, two levels of exceptions', async () => {
    const host = memoryHost(undefined, [
      { placeId: 'top', switchId: 'changeAmount', on: false },
      { placeId: 'east', switchId: 'changeAmount', on: true },
      { placeId: 'north', switchId: 'changeAmount', on: false },
    ]);
    const inh = host.inheritance;
    expect((await inh.switchesOf('three')).changeAmount).toEqual({ on: false, from: 'top' });
    expect((await inh.switchesOf('two')).changeAmount).toEqual({ on: true, from: 'east' });
    expect((await inh.switchesOf('one')).changeAmount).toEqual({ on: false, from: 'north' });
    await expect(inh.set('a', 'one', 'amount', 5, TX)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(inh.set('a', 'two', 'amount', 5, TX)).resolves.toBeUndefined();
  });

  it('a kept value comes back when its switch turns on again', async () => {
    const host = memoryHost();
    await host.inheritance.set('a', 'two', 'amount', 120, TX);
    host.setSwitch({ placeId: 'top', switchId: 'changeAmount', on: false });
    expect((await host.inheritance.resolve('a', 'two')).fields.amount).toMatchObject({
      value: 100,
      kept: { value: 120, reason: 'switch-off' },
    });
    host.setSwitch({ placeId: 'top', switchId: 'changeAmount', on: true });
    expect((await host.inheritance.resolve('a', 'two')).fields.amount).toMatchObject({ value: 120, from: 'two' });
  });

  it('refuses locked, not offered, unknown field, unknown item and places outside', async () => {
    const inh = memoryHost({ sourceId: 'east', offeredAt: ['north', 'one'], locked: ['title'] }).inheritance;
    await expect(inh.set('a', 'one', 'title', 'x', TX)).rejects.toMatchObject({ code: 'locked' });
    await expect(inh.set('a', 'two', 'amount', 1, TX)).rejects.toMatchObject({ code: 'not-offered' });
    await expect(inh.set('a', 'one', 'nope', 1, TX)).rejects.toMatchObject({ code: 'unknown-field' });
    await expect(inh.set('a', 'three', 'amount', 1, TX)).rejects.toMatchObject({ code: 'outside' });
    await expect(inh.resolve('b', 'one')).rejects.toMatchObject({ code: 'unknown-item' });
    await expect(inh.resolve('a', 'ghost')).rejects.toMatchObject({ code: 'outside' });
    await expect(inh.follow('a', 'east', 'amount', TX)).rejects.toMatchObject({ code: 'outside' });
    await expect(inh.follow('a', 'top', 'amount', TX)).rejects.toBeInstanceOf(TenantInheritanceError);
    // The source edits its own locked field.
    await expect(inh.set('a', 'east', 'title', 'Source', TX)).resolves.toBeUndefined();
  });

  it('an item offered at a group: a place below it may override, a group may override for the offered places below it', async () => {
    const host = memoryHost({ sourceId: 'top', offeredAt: ['east'], locked: [] });
    await expect(host.inheritance.set('a', 'one', 'amount', 80, TX)).resolves.toBeUndefined();
    expect((await host.inheritance.resolve('a', 'one')).fields.amount).toMatchObject({ value: 80, from: 'one' });
    await expect(host.inheritance.set('a', 'three', 'amount', 1, TX)).rejects.toMatchObject({ code: 'not-offered' });

    const below = memoryHost({ sourceId: 'top', offeredAt: ['one'], locked: [] });
    await expect(below.inheritance.set('a', 'east', 'amount', 90, TX)).resolves.toBeUndefined();
    expect((await below.inheritance.resolve('a', 'one')).fields.amount).toMatchObject({ value: 90, from: 'east' });
    expect((await below.inheritance.resolve('a', 'east')).fields.amount).toMatchObject({
      value: 90,
      from: 'east',
      following: false,
    });
    expect((await below.inheritance.resolve('a', 'two')).fields.amount).toMatchObject({ value: 100, from: 'top' });
    // A group with no offered place below it is refused.
    await expect(below.inheritance.set('a', 'three', 'amount', 1, TX)).rejects.toMatchObject({ code: 'not-offered' });
  });

  it('reads the subtree only for a place the item is not offered at, when the reach is a list', async () => {
    const host = memoryHost({ sourceId: 'top', offeredAt: ['one'], locked: [] });
    await host.inheritance.resolve('a', 'one');
    expect(host.calls).not.toContain('treeDescendants');
    await host.inheritance.resolve('a', 'east');
    expect(host.calls.filter((c) => c === 'treeDescendants')).toHaveLength(1);
    const all = memoryHost();
    await all.inheritance.set('a', 'east', 'amount', 1, TX);
    expect(all.calls).not.toContain('treeDescendants');
  });

  it('refuses a switches read that answers a place it was not asked about', async () => {
    const host = memoryHost(undefined, [], async () => [{ placeId: 'three', switchId: 'changeAmount', on: false }]);
    await expect(host.inheritance.resolve('a', 'one')).rejects.toMatchObject({ code: 'corrupt-read' });
  });

  it('previews a change with its counts and writes nothing', async () => {
    const host = memoryHost();
    const inh = host.inheritance;
    await inh.set('a', 'two', 'amount', 120, TX);
    const mark = host.calls.length;
    const impact = await inh.preview('a', { kind: 'value', placeId: 'top', field: 'amount', value: 110 });
    expect(impact.counts).toMatchObject({ places: 6, moves: 5, notices: 1 });
    const previewCalls = host.calls.slice(mark);
    expect(previewCalls).not.toContain('setValue');
    expect(previewCalls).not.toContain('dropValue');
    expect(previewCalls.filter((c) => c === 'switchesAt')).toHaveLength(1);

    const off = await inh.preview('a', { kind: 'switch', placeId: 'top', switchId: 'changeAmount', on: false });
    expect(off.counts).toMatchObject({ kept: 1, switched: 6 });
    await expect(inh.preview('a', { kind: 'switch', placeId: 'top', switchId: 'nope', on: true })).rejects.toMatchObject({
      code: 'unknown-switch',
    });
    await expect(inh.preview('a', { kind: 'value', placeId: 'ghost', field: 'amount', value: 1 })).rejects.toMatchObject({
      code: 'outside',
    });
  });
});

describe('the inheritance config', () => {
  function keyOf(run: () => unknown): string {
    try {
      run();
    } catch (error) {
      expect(error).toBeInstanceOf(TenantConfigError);
      return (error as TenantConfigError).key;
    }
    throw new Error('expected a TenantConfigError');
  }
  const tree = createTenantTree(treePort());
  const port = memoryHost().port;
  const check = (over: Record<string, unknown>) => () => validateInheritance({ ...RULES, tree, port, ...over });

  it('names each wrong key', () => {
    expect(keyOf(() => validateInheritance(null))).toBe('inheritance');
    expect(keyOf(check({ tree: undefined }))).toBe('inheritance.tree');
    expect(keyOf(check({ port: undefined }))).toBe('inheritance.port');
    expect(keyOf(check({ fields: [] }))).toBe('inheritance.fields');
    expect(keyOf(check({ fields: ['title', ''] }))).toBe('inheritance.fields[1]');
    expect(keyOf(check({ fields: ['title', 'title'] }))).toBe('inheritance.fields[1]');
    expect(keyOf(check({ switches: [] }))).toBe('inheritance.switches');
    expect(keyOf(check({ switches: { changeAmount: 'yes' } }))).toBe('inheritance.switches.changeAmount');
    expect(keyOf(check({ gates: null }))).toBe('inheritance.gates');
    expect(keyOf(check({ gates: { other: 'changeAmount' } }))).toBe('inheritance.gates.other');
    expect(keyOf(check({ gates: { amount: 'nope' } }))).toBe('inheritance.gates.amount');
  });

  it.each(TENANT_INHERITANCE_PORT_METHODS)('names inheritance.port.%s', (method) => {
    const broken = { ...port, [method]: undefined };
    expect(keyOf(check({ port: broken }))).toBe(`inheritance.port.${method}`);
  });

  it('freezes the rules it keeps', () => {
    const rules = validateInheritance({ ...RULES, tree, port });
    expect(Object.isFrozen(rules.fields)).toBe(true);
    expect(Object.isFrozen(rules.switches)).toBe(true);
  });
});

describe('createApiTenant with inheritance', () => {
  it('a host with no inheritance gets no tenant.inheritance', () => {
    const tenant = createApiTenant({ ...serverConfig(), tree: treePort() });
    expect('inheritance' in tenant).toBe(false);
  });

  it('a host with a tree and inheritance gets tenant.inheritance over that tree', async () => {
    const { port } = memoryHost();
    const tenant = createApiTenant({ ...serverConfig(), tree: treePort(), inheritance: { ...RULES, port } });
    expect((await tenant.inheritance?.resolve('a', 'one'))?.fields.amount?.value).toBe(100);
  });

  it('refuses inheritance without a tree, and a wrong member by name', () => {
    const { port } = memoryHost();
    expect(keyOf2(() => createApiTenant({ ...serverConfig(), inheritance: { ...RULES, port } }))).toBe('inheritance');
    expect(
      keyOf2(() => createApiTenant({ ...serverConfig(), tree: treePort(), inheritance: { ...RULES, port: { ...port, setValue: undefined } } } as never)),
    ).toBe('inheritance.port.setValue');
  });
});

function keyOf2(run: () => unknown): string {
  try {
    run();
  } catch (error) {
    if (error instanceof TenantConfigError) return error.key;
    throw error;
  }
  throw new Error('expected a TenantConfigError');
}

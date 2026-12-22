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

function treePort(): TenantTreePort<FakeTx> {
  const byId = new Map(NODES.map((n) => [n.id, n]));
  return {
    treeNode: async (id) => byId.get(id) ?? null,
    treeAncestors: async (id) => {
      const ids = new Set(byId.get(id)?.path.slice(1, -1).split('/') ?? []);
      return NODES.filter((n) => ids.has(n.id));
    },
    treeDescendants: async (id) => {
      const top = byId.get(id);
      return top ? NODES.filter((n) => n.path.startsWith(top.path)) : [];
    },
    moveSubtree: async () => 0,
  };
}

function memoryHost(source: ItemSource = { sourceId: 'top', offeredAt: null, locked: [] }) {
  const items = new Map<string, ItemSource>([['a', source]]);
  let values: PlacedValue<unknown>[] = [
    { placeId: 'top', field: 'title', value: 'Plain' },
    { placeId: 'top', field: 'amount', value: 100 },
  ];
  const switches: PlacedSwitch[] = [];
  const calls: string[] = [];
  const txs: unknown[] = [];
  const port: TenantInheritancePort<unknown, FakeTx> = {
    itemSource: async (itemId) => {
      calls.push('itemSource');
      return items.get(itemId) ?? null;
    },
    itemValues: async () => {
      calls.push('itemValues');
      return values.map((v) => ({ ...v }));
    },
    switchesAt: async (placeIds) => {
      calls.push('switchesAt');
      return switches.filter((s) => placeIds.includes(s.placeId));
    },
    setValue: async (_itemId, placeId, field, value, tx) => {
      calls.push('setValue');
      txs.push(tx);
      values = [...values.filter((v) => !(v.placeId === placeId && v.field === field)), { placeId, field, value }];
    },
    dropValue: async (_itemId, placeId, field, tx) => {
      calls.push('dropValue');
      txs.push(tx);
      const before = values.length;
      values = values.filter((v) => !(v.placeId === placeId && v.field === field));
      return values.length < before;
    },
  };
  const inheritance = createTenantInheritance({ ...RULES, tree: createTenantTree(treePort()), port });
  return { inheritance, port, calls, txs, switches, items };
}

describe('createTenantInheritance', () => {
  it('follow, override and back to following through the port, on the caller transaction', async () => {
    const { inheritance, calls, txs } = memoryHost();
    expect((await inheritance.resolve('a', 'two')).fields.amount).toMatchObject({ value: 100, following: true });

    await inheritance.set('a', 'two', 'amount', 120, TX);
    expect((await inheritance.resolve('a', 'two')).fields.amount).toMatchObject({ value: 120, from: 'two', following: false });
    expect((await inheritance.resolve('a', 'one')).fields.amount).toMatchObject({ value: 100, from: 'top' });

    calls.length = 0;
    expect(await inheritance.follow('a', 'two', 'amount', TX)).toBe(true);
    expect(await inheritance.follow('a', 'two', 'amount', TX)).toBe(false);
    expect(calls.filter((c) => c === 'dropValue')).toHaveLength(2);
    expect((await inheritance.resolve('a', 'two')).fields.amount).toMatchObject({ value: 100, following: true });
    expect(txs.every((tx) => tx === TX)).toBe(true);
  });

  it('reads each thing once per resolve', async () => {
    const { inheritance, calls } = memoryHost();
    await inheritance.resolve('a', 'one');
    expect(calls.sort()).toEqual(['itemSource', 'itemValues', 'switchesAt']);
  });

  it('switches: the nearest place wins, two levels of exceptions', async () => {
    const { inheritance, switches } = memoryHost();
    switches.push(
      { placeId: 'top', switchId: 'changeAmount', on: false },
      { placeId: 'east', switchId: 'changeAmount', on: true },
      { placeId: 'north', switchId: 'changeAmount', on: false },
    );
    expect((await inheritance.switchesOf('three')).changeAmount).toEqual({ on: false, from: 'top' });
    expect((await inheritance.switchesOf('two')).changeAmount).toEqual({ on: true, from: 'east' });
    expect((await inheritance.switchesOf('one')).changeAmount).toEqual({ on: false, from: 'north' });
    await expect(inheritance.set('a', 'one', 'amount', 5, TX)).rejects.toMatchObject({ code: 'forbidden' });
    await expect(inheritance.set('a', 'two', 'amount', 5, TX)).resolves.toBeUndefined();
  });

  it('a kept value comes back when its switch turns on again', async () => {
    const { inheritance, switches } = memoryHost();
    await inheritance.set('a', 'two', 'amount', 120, TX);
    switches.push({ placeId: 'top', switchId: 'changeAmount', on: false });
    expect((await inheritance.resolve('a', 'two')).fields.amount).toMatchObject({
      value: 100,
      kept: { value: 120, reason: 'switch-off' },
    });
    switches.length = 0;
    expect((await inheritance.resolve('a', 'two')).fields.amount).toMatchObject({ value: 120, from: 'two' });
  });

  it('refuses locked, not offered, unknown field, unknown item and places outside', async () => {
    const locked = memoryHost({ sourceId: 'east', offeredAt: ['north', 'one'], locked: ['title'] });
    const inh = locked.inheritance;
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

  it('refuses a switches read that answers a place it was not asked about', async () => {
    const { inheritance, port } = memoryHost();
    port.switchesAt = async () => [{ placeId: 'three', switchId: 'changeAmount', on: false }];
    await expect(inheritance.resolve('a', 'one')).rejects.toMatchObject({ code: 'corrupt-read' });
  });

  it('previews a change with its counts and writes nothing', async () => {
    const { inheritance, calls } = memoryHost();
    await inheritance.set('a', 'two', 'amount', 120, TX);
    calls.length = 0;
    const impact = await inheritance.preview('a', { kind: 'value', placeId: 'top', field: 'amount', value: 110 });
    expect(impact.counts).toMatchObject({ places: 6, moves: 5, notices: 1 });
    expect(calls).not.toContain('setValue');
    expect(calls).not.toContain('dropValue');
    expect(calls.filter((c) => c === 'switchesAt')).toHaveLength(1);

    const off = await inheritance.preview('a', { kind: 'switch', placeId: 'top', switchId: 'changeAmount', on: false });
    expect(off.counts).toMatchObject({ kept: 1, switched: 6 });
    await expect(inheritance.preview('a', { kind: 'switch', placeId: 'top', switchId: 'nope', on: true })).rejects.toMatchObject({
      code: 'unknown-switch',
    });
    await expect(inheritance.preview('a', { kind: 'value', placeId: 'ghost', field: 'amount', value: 1 })).rejects.toMatchObject({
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

import { describe, expect, it, vi } from 'vitest';

import {
  TENANT_PLACES_PORT_METHODS,
  TenantPlaceError,
  createTenantPlaces,
  type TenantPlace,
  type TenantPlaceHooks,
  type TenantPlacesPort,
} from '../network';
import { TENANT_TREE_PORT_METHODS } from '../port';
import { TenantTreeError, createTenantTree } from '../tree';
import { TenantConfigError } from '../validate';

/**
 * An in-memory host with REAL transaction semantics: an act runs on a copy of
 * the rows and the copy replaces the committed rows only when the act
 * resolves. A throw anywhere (a refusal, a host hook) leaves the committed
 * rows as they were, the way a database rolls the caller's transaction back.
 * Every port call is counted, so "one call" is asserted, not assumed.
 */
interface FakeTx {
  rows: Map<string, TenantPlace>;
}

type AddressScope = 'platform' | 'parent';

function place(
  id: string,
  kind: TenantPlace['kind'],
  parent: TenantPlace | null,
  extra: Partial<Pick<TenantPlace, 'name' | 'address' | 'code'>> = {},
): TenantPlace {
  return {
    id,
    kind,
    parentId: parent?.id ?? null,
    path: `${parent?.path ?? '/'}${id}/`,
    name: extra.name ?? `Name ${id}`,
    address: extra.address ?? `addr-${id}`,
    code: extra.code ?? null,
  };
}

function memoryHost(initial: TenantPlace[], scope: AddressScope = 'platform') {
  // One state object, mutated by property: the commit and the id sequence live here.
  const state = { committed: new Map(initial.map((row) => [row.id, { ...row }])), next: 0 };
  const callLog: string[] = [];
  const rowsOf = (tx: FakeTx | undefined) => tx?.rows ?? state.committed;
  const copy = (row: TenantPlace): TenantPlace => ({ ...row });
  const port: TenantPlacesPort<FakeTx> = {
    treeNode: async (id, tx) => {
      callLog.push('treeNode');
      const row = rowsOf(tx).get(id);
      return row ? { id: row.id, parentId: row.parentId, path: row.path } : null;
    },
    treeAncestors: async (id, tx) => {
      callLog.push('treeAncestors');
      const row = rowsOf(tx).get(id);
      if (!row) return [];
      const ids = new Set(row.path.slice(1, -1).split('/'));
      return [...rowsOf(tx).values()].filter((node) => ids.has(node.id)).map(copy);
    },
    treeDescendants: async (id, tx) => {
      callLog.push('treeDescendants');
      const row = rowsOf(tx).get(id);
      if (!row) return [];
      return [...rowsOf(tx).values()].filter((node) => node.path.startsWith(row.path)).map(copy);
    },
    moveSubtree: async (move, tx) => {
      callLog.push('moveSubtree');
      const rows = tx.rows;
      const top = rows.get(move.id);
      if (!top || top.path !== move.fromPath) return 0;
      const moving = [...rows.values()].filter((row) => row.path.startsWith(move.fromPath));
      for (const row of moving) {
        row.path = move.toPath + row.path.slice(move.fromPath.length);
        if (row.id === move.id) row.parentId = move.parentId;
      }
      return moving.length;
    },
    place: async (id, tx) => {
      callLog.push('place');
      const row = rowsOf(tx).get(id);
      return row ? copy(row) : null;
    },
    placesBelow: async (id, tx) => {
      callLog.push('placesBelow');
      const row = rowsOf(tx).get(id);
      if (!row) return [];
      return [...rowsOf(tx).values()].filter((node) => node.path.startsWith(row.path)).map(copy);
    },
    placeChildren: async (parentId, tx) => {
      callLog.push('placeChildren');
      return [...rowsOf(tx).values()].filter((node) => node.parentId === parentId).map(copy);
    },
    addressTaken: async (address, at, tx) => {
      callLog.push('addressTaken');
      return [...tx.rows.values()].some(
        (row) =>
          row.id !== at.exceptId &&
          row.address === address &&
          (scope === 'platform' || row.parentId === at.parentId),
      );
    },
    createPlace: async (draft, tx) => {
      callLog.push('createPlace');
      // The port contract: the parent must still exist on tx (a foreign key would refuse).
      if (draft.parentId !== null && !tx.rows.has(draft.parentId)) throw new Error('parent is gone');
      state.next += 1;
      const id = `new${state.next}`;
      const row: TenantPlace = {
        id,
        kind: draft.kind,
        parentId: draft.parentId,
        path: `${draft.parentPath ?? '/'}${id}/`,
        name: draft.name,
        address: draft.address,
        code: draft.code,
      };
      tx.rows.set(id, row);
      return copy(row);
    },
    renamePlace: async (id, name, tx) => {
      callLog.push('renamePlace');
      const row = tx.rows.get(id);
      if (!row) return 0;
      row.name = name;
      return 1;
    },
    setPlaceCode: async (id, code, tx) => {
      callLog.push('setPlaceCode');
      const row = tx.rows.get(id);
      if (!row) return 0;
      row.code = code;
      return 1;
    },
    deletePlaces: async (ids, tx) => {
      callLog.push('deletePlaces');
      // The port contract: delete NOTHING when a place outside `ids` sits under one of them.
      const named = new Set(ids);
      if ([...tx.rows.values()].some((row) => !named.has(row.id) && row.parentId !== null && named.has(row.parentId))) {
        return 0;
      }
      return ids.filter((id) => tx.rows.delete(id)).length;
    },
  };
  /** Run an act in a transaction: committed only when it resolves. */
  async function inTx<T>(act: (tx: FakeTx) => Promise<T>): Promise<T> {
    const tx: FakeTx = { rows: new Map([...state.committed].map(([id, row]) => [id, { ...row }])) };
    const result = await act(tx);
    state.committed = tx.rows;
    return result;
  }
  return {
    port,
    calls: callLog,
    inTx,
    rows: () => state.committed,
  };
}

/**
 *   net
 *   ├── north (group, code N1)
 *   │   ├── shop1 (unit, code A1)
 *   │   └── shop2 (unit)
 *   ├── south (group)
 *   │   └── inner (group)
 *   │       └── deep (group)
 *   └── empty (group)
 */
function network() {
  const net = place('net', 'network', null);
  const north = place('north', 'group', net, { code: 'N1' });
  const shop1 = place('shop1', 'unit', north, { code: 'A1', address: 'shop-one' });
  const shop2 = place('shop2', 'unit', north);
  const south = place('south', 'group', net);
  const inner = place('inner', 'group', south);
  const deep = place('deep', 'group', inner);
  const empty = place('empty', 'group', net);
  return [net, north, shop1, shop2, south, inner, deep, empty];
}

function setup(hooks?: TenantPlaceHooks<FakeTx>, scope?: AddressScope) {
  const fake = memoryHost(network(), scope);
  return { ...fake, places: createTenantPlaces(fake.port, hooks === undefined ? {} : { hooks }) };
}

async function refusal(promise: Promise<unknown>): Promise<TenantPlaceError> {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(TenantPlaceError);
  return error as TenantPlaceError;
}

describe('createTenantPlaces: startup validation', () => {
  it('names a missing port member, tree or place', () => {
    const { port } = memoryHost([]);
    for (const method of [...TENANT_TREE_PORT_METHODS, ...TENANT_PLACES_PORT_METHODS]) {
      const broken = { ...port, [method]: undefined } as unknown as TenantPlacesPort<FakeTx>;
      expect(() => createTenantPlaces(broken)).toThrow(TenantConfigError);
      try {
        createTenantPlaces(broken);
      } catch (error) {
        expect((error as TenantConfigError).key).toBe(`places.${method}`);
      }
    }
  });

  it('refuses a port that is not an object, and a member that is not a function', () => {
    expect(() => createTenantPlaces(null as unknown as TenantPlacesPort)).toThrow(/"places"/u);
    const { port } = memoryHost([]);
    const broken = { ...port, deletePlaces: 'no' } as unknown as TenantPlacesPort<FakeTx>;
    expect(() => createTenantPlaces(broken)).toThrow(/"places.deletePlaces" must be a function/u);
  });

  it('refuses a hook that is not a function, named', () => {
    const { port } = memoryHost([]);
    const hooks = { afterMove: 'later' } as unknown as TenantPlaceHooks<FakeTx>;
    expect(() => createTenantPlaces(port, { hooks })).toThrow(/"places.hooks.afterMove"/u);
    expect(() => createTenantPlaces(port, { hooks: 3 as unknown as TenantPlaceHooks<FakeTx> })).toThrow(
      /"places.hooks"/u,
    );
  });
});

describe('reads', () => {
  it('placeOf answers one place in one call, or null', async () => {
    const { places, calls } = setup();
    expect(await places.placeOf('shop1')).toMatchObject({ kind: 'unit', code: 'A1', address: 'shop-one' });
    expect(await places.placeOf('ghost')).toBeNull();
    expect(calls).toEqual(['place', 'place']);
  });

  it('placesBelow answers the subtree shallowest first in one call', async () => {
    const { places, calls } = setup();
    const below = await places.placesBelow('south');
    expect(below.map((each) => each.id)).toEqual(['south', 'inner', 'deep']);
    expect(calls).toEqual(['placesBelow']);
    expect((await refusal(places.placesBelow('ghost'))).code).toBe('unknown-place');
  });

  it('refuses a place the host returns with an unknown kind', async () => {
    const host = memoryHost([{ ...place('odd', 'unit', null), kind: 'shop' as TenantPlace['kind'] }]);
    const places = createTenantPlaces(host.port);
    await expect(places.placeOf('odd')).rejects.toBeInstanceOf(TenantTreeError);
  });

  it('keeps the tree functions working over the extended port', async () => {
    const { port } = setup();
    const tree = createTenantTree(port);
    expect(await tree.rootOf('deep')).toBe('net');
    expect((await tree.ancestorsOf('deep')).map((node) => node.id)).toEqual(['inner', 'south', 'net']);
  });
});

describe('create', () => {
  it('creates a unit under a group, the after-create hook seeing the contact e-mail', async () => {
    const afterCreate = vi.fn();
    const { places, inTx, rows } = setup({ afterCreate });
    const created = await inTx((tx) =>
      places.create(
        { kind: 'unit', parentId: 'north', name: '  Third  ', address: 'third', code: 'b2', contactEmail: 'who@x.test' },
        tx,
      ),
    );
    expect(created).toMatchObject({ kind: 'unit', parentId: 'north', path: '/net/north/new1/', name: 'Third', code: 'b2' });
    expect(rows().get('new1')).toMatchObject({ name: 'Third' });
    expect(afterCreate).toHaveBeenCalledWith({ place: created, contactEmail: 'who@x.test' }, expect.anything());
  });

  it('creates a network as a root, with no code check', async () => {
    const { places, inTx, calls } = setup();
    const created = await inTx((tx) => places.create({ kind: 'network', parentId: null, name: 'Other', address: 'other', code: 'X' }, tx));
    expect(created.path).toBe('/new1/');
    expect(calls).not.toContain('placeChildren');
  });

  it('refuses a code a sibling has in other capitals, naming the field, writing nothing', async () => {
    const { places, inTx, rows, calls } = setup();
    const error = await refusal(
      inTx((tx) => places.create({ kind: 'unit', parentId: 'north', name: 'X', address: 'x', code: 'a1' }, tx)),
    );
    expect(error).toMatchObject({ code: 'code-taken', field: 'code' });
    expect(calls).not.toContain('createPlace');
    expect(rows().size).toBe(8);
  });

  it('accepts the same code under another parent', async () => {
    const { places, inTx } = setup();
    const created = await inTx((tx) => places.create({ kind: 'unit', parentId: 'empty', name: 'X', address: 'x', code: 'A1' }, tx));
    expect(created.code).toBe('A1');
  });

  it('refuses an address taken in the host scope, naming the field', async () => {
    const { places, inTx } = setup();
    const error = await refusal(
      inTx((tx) => places.create({ kind: 'unit', parentId: 'empty', name: 'X', address: 'shop-one' }, tx)),
    );
    expect(error).toMatchObject({ code: 'address-taken', field: 'address' });
  });

  it('refuses a place below a unit, a group as a root and a network below a group', async () => {
    const { places, inTx } = setup();
    const cases = [
      { kind: 'group' as const, parentId: 'shop1' },
      { kind: 'group' as const, parentId: null },
      { kind: 'network' as const, parentId: 'north' },
    ];
    for (const at of cases) {
      const error = await refusal(inTx((tx) => places.create({ ...at, name: 'X', address: 'x' }, tx)));
      expect(error).toMatchObject({ code: 'kind', field: 'parentId' });
    }
  });

  it('refuses an empty name or address, an unknown kind and an unknown parent, each named', async () => {
    const { places, inTx } = setup();
    const base = { kind: 'unit' as const, parentId: 'north', name: 'X', address: 'x' };
    const cases: Array<[Partial<typeof base> & { code?: unknown }, string, string]> = [
      [{ name: '  ' }, 'invalid', 'name'],
      [{ address: '' }, 'invalid', 'address'],
      [{ kind: 'shop' as 'unit' }, 'invalid', 'kind'],
      [{ parentId: 'ghost' }, 'unknown-place', 'parentId'],
      [{ code: 7 }, 'invalid', 'code'],
    ];
    for (const [patch, code, field] of cases) {
      const input = { ...base, ...patch } as Parameters<typeof places.create>[0];
      expect(await refusal(inTx((tx) => places.create(input, tx)))).toMatchObject({ code, field });
    }
  });

  it('refuses a create whose parent went between the plan and the write: nothing orphaned', async () => {
    // Another transaction deleted "north" after the plan read it.
    const { places, inTx, rows } = setup({
      beforeCreate: (_event, tx) => {
        tx.rows.delete('north');
      },
    });
    await expect(
      inTx((tx) => places.create({ kind: 'unit', parentId: 'north', name: 'Late', address: 'late' }, tx)),
    ).rejects.toThrow('parent is gone');
    expect(rows().has('north')).toBe(true);
    expect([...rows().values()].some((row) => row.name === 'Late')).toBe(false);
  });

  it('refuses a created row whose path disagrees with the plan', async () => {
    const host = memoryHost(network());
    host.port.createPlace = async (draft) => ({ ...place('bad', draft.kind, null), name: draft.name });
    const places = createTenantPlaces(host.port);
    await expect(
      host.inTx((tx) => places.create({ kind: 'unit', parentId: 'north', name: 'X', address: 'x' }, tx)),
    ).rejects.toMatchObject({ code: 'corrupt-path' });
  });

  it('a throwing before-create hook undoes the act: nothing written', async () => {
    const { places, inTx, rows, calls } = setup({
      beforeCreate: () => {
        throw new Error('host says no');
      },
    });
    await expect(
      inTx((tx) => places.create({ kind: 'unit', parentId: 'north', name: 'X', address: 'x' }, tx)),
    ).rejects.toThrow('host says no');
    expect(calls).not.toContain('createPlace');
    expect(rows().has('new1')).toBe(false);
  });

  it('a throwing after-create hook undoes the act: the row is rolled back', async () => {
    const { places, inTx, rows, calls } = setup({
      afterCreate: async () => {
        throw new Error('role conversion failed');
      },
    });
    await expect(
      inTx((tx) => places.create({ kind: 'unit', parentId: 'north', name: 'X', address: 'x' }, tx)),
    ).rejects.toThrow('role conversion failed');
    expect(calls).toContain('createPlace');
    expect(rows().has('new1')).toBe(false);
  });
});

describe('rename and code', () => {
  it('renames, trimmed', async () => {
    const { places, inTx, rows } = setup();
    await inTx((tx) => places.rename('north', ' North side ', tx));
    expect(rows().get('north')?.name).toBe('North side');
  });

  it('refuses an empty name and an unknown place', async () => {
    const { places, inTx } = setup();
    expect(await refusal(inTx((tx) => places.rename('north', '', tx)))).toMatchObject({ code: 'invalid', field: 'name' });
    expect((await refusal(inTx((tx) => places.rename('ghost', 'X', tx)))).code).toBe('unknown-place');
  });

  it('refuses a sibling code in other capitals, accepts its own in other capitals, and clears with null', async () => {
    const { places, inTx, rows } = setup();
    expect(await refusal(inTx((tx) => places.setCode('shop2', 'A1', tx)))).toMatchObject({
      code: 'code-taken',
      field: 'code',
    });
    expect(await refusal(inTx((tx) => places.setCode('shop2', ' a1 ', tx)))).toMatchObject({ code: 'code-taken' });
    await inTx((tx) => places.setCode('shop1', 'a1', tx));
    expect(rows().get('shop1')?.code).toBe('a1');
    await inTx((tx) => places.setCode('shop1', null, tx));
    expect(rows().get('shop1')?.code).toBeNull();
    await inTx((tx) => places.setCode('shop2', '  ', tx));
    expect(rows().get('shop2')?.code).toBeNull();
  });
});

describe('move', () => {
  it('moves a group with everything inside it, the after-move hook seeing the moved place', async () => {
    const afterMove = vi.fn();
    const { places, inTx, rows } = setup({ afterMove });
    const written = await inTx((tx) => places.move('north', 'south', tx));
    expect(written).toBe(3);
    expect(rows().get('shop1')?.path).toBe('/net/south/north/shop1/');
    const event = afterMove.mock.calls[0]?.[0] as { place: TenantPlace; fromParentId: string; toParentId: string };
    expect(event).toMatchObject({ fromParentId: 'net', toParentId: 'south', rows: 3 });
    expect(event.place).toMatchObject({ id: 'north', parentId: 'south', path: '/net/south/north/' });
  });

  it('answers 0 and calls no hook when the place is already there', async () => {
    const beforeMove = vi.fn();
    const { places, inTx } = setup({ beforeMove });
    expect(await inTx((tx) => places.move('shop1', 'north', tx))).toBe(0);
    expect(beforeMove).not.toHaveBeenCalled();
  });

  it('refuses a cycle, a place under a unit and a network that moves', async () => {
    const { places, inTx } = setup();
    await expect(inTx((tx) => places.move('south', 'deep', tx))).rejects.toMatchObject({ code: 'cycle' });
    await expect(inTx((tx) => places.move('south', 'south', tx))).rejects.toMatchObject({ code: 'cycle' });
    expect(await refusal(inTx((tx) => places.move('shop2', 'shop1', tx)))).toMatchObject({ code: 'kind', field: 'parentId' });
    expect(await refusal(inTx((tx) => places.move('net', 'north', tx)))).toMatchObject({ code: 'kind' });
    expect(await refusal(inTx((tx) => places.move('shop1', null, tx)))).toMatchObject({ code: 'kind' });
  });

  it('refuses a move to where a sibling has the code in other capitals', async () => {
    const host = memoryHost([...network(), place('dup', 'unit', place('empty', 'group', place('net', 'network', null)), { code: 'a1' })]);
    const places = createTenantPlaces(host.port);
    expect(await refusal(host.inTx((tx) => places.move('shop1', 'empty', tx)))).toMatchObject({
      code: 'code-taken',
      field: 'code',
    });
    expect(host.rows().get('shop1')?.parentId).toBe('north');
  });

  it('refuses a move to where the address is taken in the host scope (parent scope)', async () => {
    const net = place('net', 'network', null);
    const empty = place('empty', 'group', net);
    const host = memoryHost([...network(), place('twin', 'unit', empty, { address: 'shop-one' })], 'parent');
    const places = createTenantPlaces(host.port);
    expect(await refusal(host.inTx((tx) => places.move('shop1', 'empty', tx)))).toMatchObject({
      code: 'address-taken',
      field: 'address',
    });
    // The same address under another parent is free in the parent scope.
    expect(await host.inTx((tx) => places.move('shop1', 'south', tx))).toBe(1);
  });

  it('a throwing before-move hook undoes the act: nothing moved', async () => {
    const { places, inTx, rows, calls } = setup({
      beforeMove: () => {
        throw new Error('not now');
      },
    });
    await expect(inTx((tx) => places.move('north', 'south', tx))).rejects.toThrow('not now');
    expect(calls).not.toContain('moveSubtree');
    expect(rows().get('north')?.parentId).toBe('net');
  });

  it('a throwing after-move hook undoes the act: the moved subtree is rolled back', async () => {
    const { places, inTx, rows, calls } = setup({
      afterMove: () => {
        throw new Error('audit failed');
      },
    });
    await expect(inTx((tx) => places.move('north', 'south', tx))).rejects.toThrow('audit failed');
    expect(calls).toContain('moveSubtree');
    expect(rows().get('north')?.path).toBe('/net/north/');
    expect(rows().get('shop1')?.path).toBe('/net/north/shop1/');
  });
});

describe('delete', () => {
  it('deletes an empty group in one call', async () => {
    const { places, inTx, rows, calls } = setup();
    expect(await inTx((tx) => places.delete('empty', tx))).toEqual(['empty']);
    expect(rows().has('empty')).toBe(false);
    expect(calls.filter((call) => call === 'deletePlaces')).toHaveLength(1);
  });

  it('refuses a group with a unit anywhere below', async () => {
    const { places, inTx, rows } = setup();
    expect((await refusal(inTx((tx) => places.delete('north', tx)))).code).toBe('has-units');
    const host = memoryHost([...network(), place('lone', 'unit', place('deep', 'group', place('inner', 'group', place('south', 'group', place('net', 'network', null)))))]);
    const deepPlaces = createTenantPlaces(host.port);
    expect((await refusal(host.inTx((tx) => deepPlaces.delete('south', tx)))).code).toBe('has-units');
    expect(rows().size).toBe(8);
  });

  it('refuses anything but a group', async () => {
    const { places, inTx } = setup();
    expect(await refusal(inTx((tx) => places.delete('shop1', tx)))).toMatchObject({ code: 'not-a-group', field: 'kind' });
    expect((await refusal(inTx((tx) => places.delete('net', tx)))).code).toBe('not-a-group');
    expect((await refusal(inTx((tx) => places.delete('ghost', tx)))).code).toBe('unknown-place');
  });

  it('asks first for a group of empty groups, naming every id, and writes nothing', async () => {
    const { places, inTx, rows, calls } = setup();
    const error = await refusal(inTx((tx) => places.delete('south', tx)));
    expect(error.code).toBe('confirm-required');
    expect(error.ids).toEqual(['south', 'inner', 'deep']);
    expect(calls).not.toContain('deletePlaces');
    expect(rows().has('south')).toBe(true);
  });

  it('with confirm, deletes the group and its empty groups in ONE call', async () => {
    const beforeDelete = vi.fn();
    const { places, inTx, rows, calls } = setup({ beforeDelete });
    expect(await inTx((tx) => places.delete('south', tx, { confirm: true }))).toEqual(['south', 'inner', 'deep']);
    expect(calls.filter((call) => call === 'deletePlaces')).toHaveLength(1);
    expect(['south', 'inner', 'deep'].some((id) => rows().has(id))).toBe(false);
    const event = beforeDelete.mock.calls[0]?.[0] as { places: TenantPlace[] };
    expect(event.places.map((each) => each.id)).toEqual(['south', 'inner', 'deep']);
  });

  it('a throwing before-delete hook undoes the act: nothing deleted', async () => {
    const { places, inTx, rows, calls } = setup({
      beforeDelete: () => {
        throw new Error('keep it');
      },
    });
    await expect(inTx((tx) => places.delete('south', tx, { confirm: true }))).rejects.toThrow('keep it');
    expect(calls).not.toContain('deletePlaces');
    expect(rows().has('deep')).toBe(true);
  });

  it('refuses when the host deleted fewer rows than planned: the tree changed', async () => {
    const host = memoryHost(network());
    host.port.deletePlaces = async () => 1;
    const places = createTenantPlaces(host.port);
    await expect(host.inTx((tx) => places.delete('south', tx, { confirm: true }))).rejects.toMatchObject({
      code: 'moved',
    });
  });

  it('refuses when a place appears under a planned id between the plan and the delete: nothing orphaned', async () => {
    // Another transaction commits a unit under "inner" after the plan read it;
    // the delete statement sees it, as it would under READ COMMITTED.
    const { places, inTx, rows } = setup({
      beforeDelete: (_event, tx) => {
        const inner = tx.rows.get('inner');
        if (inner !== undefined) tx.rows.set('late', place('late', 'unit', inner));
      },
    });
    await expect(inTx((tx) => places.delete('south', tx, { confirm: true }))).rejects.toMatchObject({
      code: 'moved',
    });
    expect(['south', 'inner', 'deep'].every((id) => rows().has(id))).toBe(true);
  });
});

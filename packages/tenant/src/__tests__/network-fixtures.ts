/**
 * The network's in-memory host, shared by the places domain tests and the
 * route tests: a places port with real transaction semantics, and one small
 * network to act on.
 */
import type { TenantPlace, TenantPlacesPort } from '../network';

/**
 * An in-memory host with REAL transaction semantics: an act runs on a copy of
 * the rows and the copy replaces the committed rows only when the act
 * resolves. A throw anywhere (a refusal, a host hook) leaves the committed
 * rows as they were, the way a database rolls the caller's transaction back.
 * Every port call is counted, so "one call" is asserted, not assumed.
 */
export interface FakeTx {
  rows: Map<string, TenantPlace>;
}

export type AddressScope = 'platform' | 'parent';

export function place(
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

export function memoryHost(initial: TenantPlace[], scope: AddressScope = 'platform') {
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
export function network() {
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

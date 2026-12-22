/**
 * The network's places table and its port, as a HOST writes them: the
 * package ships no model and no migration (a place is the host's row), so
 * this file is the adopter's half of `TenantPlacesPort`, in plain SQL.
 *
 * What the package REQUIRES of it, and what this table holds:
 *
 * - the parent foreign key (`ON DELETE NO ACTION`), which makes a create
 *   under a deleted parent and a delete that would orphan a child fail;
 * - one code per parent, whatever the capitals (a unique index on
 *   `(parent_id, lower(code))`), and one address on the whole platform;
 * - the row held to its own path (`/<own id>/` exactly when it has no
 *   parent), and a byte-ordered path, so a subtree is one range read;
 * - a move that locks the subtree and the new parent by id, then rewrites
 *   them in ONE statement, only while the plan still holds.
 *
 * PGlite has ONE connection, so the harness's transactions run one after
 * another: what its tests show is that the outcome holds when two acts land
 * back to back, not how two interleave on a server.
 */
import { randomUUID } from 'node:crypto';

import type { PGlite } from '@electric-sql/pglite';
import type { TenantPlace, TenantPlacesPort } from '@12-apps/tenant/network';

import type { SqlRunner } from './rbac-db-shared';

export async function createTenantNetworkTables(pg: PGlite): Promise<void> {
  await pg.exec(`
    CREATE TABLE IF NOT EXISTS tenant_network_places (
      id TEXT PRIMARY KEY CHECK (position('/' in id) = 0),
      kind TEXT NOT NULL CHECK (kind IN ('network', 'group', 'unit')),
      parent_id TEXT REFERENCES tenant_network_places (id) ON DELETE NO ACTION,
      path TEXT COLLATE "C" NOT NULL,
      name TEXT NOT NULL,
      address TEXT NOT NULL UNIQUE,
      code TEXT,
      CHECK ((parent_id IS NULL) = (path = '/' || id || '/')),
      CHECK (right(path, length(id) + 2) = '/' || id || '/')
    );
    CREATE UNIQUE INDEX IF NOT EXISTS tenant_network_places_code
      ON tenant_network_places (parent_id, lower(code)) WHERE code IS NOT NULL;
    CREATE INDEX IF NOT EXISTS tenant_network_places_path ON tenant_network_places (path);
  `);
}

/**
 * Two networks. `net-a`: north (code N1: shop-1 code A1, shop-2), south
 * (inner, empty), spare (empty). `net-b`: west (shop-3).
 */
const SEED: readonly [id: string, kind: string, parent: string | null, code: string | null][] = [
  ['net-a', 'network', null, null],
  ['north', 'group', 'net-a', 'N1'],
  ['shop-1', 'unit', 'north', 'A1'],
  ['shop-2', 'unit', 'north', null],
  ['south', 'group', 'net-a', null],
  ['inner', 'group', 'south', null],
  ['spare', 'group', 'net-a', null],
  ['net-b', 'network', null, null],
  ['west', 'group', 'net-b', null],
  ['shop-3', 'unit', 'west', null],
];

/** Wipe + reseed the places: the `/__harness/reset` contract. Parents come first in SEED. */
export async function reseedTenantNetwork(pg: PGlite): Promise<void> {
  await pg.exec('DELETE FROM tenant_network_places');
  const paths = new Map<string, string>();
  for (const [id, kind, parent, code] of SEED) {
    const path = `${parent === null ? '/' : (paths.get(parent) as string)}${id}/`;
    paths.set(id, path);
    await pg.query(
      `INSERT INTO tenant_network_places (id, kind, parent_id, path, name, address, code)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, kind, parent, path, `Place ${id}`, `${id}.example`, code],
    );
  }
}

/** Create the table and seed it: what `provisionStored` runs once per backend. */
export async function provisionTenantNetwork(pg: PGlite): Promise<void> {
  await createTenantNetworkTables(pg);
  await reseedTenantNetwork(pg);
}

const COLUMNS = `id, kind, parent_id AS "parentId", path, name, address, code`;

/** The upper bound of a path's subtree under byte order: the prefix with its last "/" turned into "0". */
function subtreeEnd(path: string): string {
  return `${path.slice(0, -1)}0`;
}

async function one(sql: SqlRunner, id: string): Promise<TenantPlace | null> {
  const { rows } = await sql.query<TenantPlace>(`SELECT ${COLUMNS} FROM tenant_network_places WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

async function below(sql: SqlRunner, id: string): Promise<TenantPlace[]> {
  const self = await one(sql, id);
  if (self === null) return [];
  const { rows } = await sql.query<TenantPlace>(
    `SELECT ${COLUMNS} FROM tenant_network_places WHERE path >= $1 AND path < $2`,
    [self.path, subtreeEnd(self.path)],
  );
  return rows;
}

/** Lock the subtree and the new parent by id, then rewrite them in ONE statement while the plan holds. */
async function moveSubtree(
  sql: SqlRunner,
  move: Parameters<TenantPlacesPort<SqlRunner>['moveSubtree']>[0],
): Promise<number> {
  const end = subtreeEnd(move.fromPath);
  await sql.query(
    `SELECT id FROM tenant_network_places
      WHERE (path >= $1 AND path < $2) OR id = $3::text ORDER BY id FOR UPDATE`,
    [move.fromPath, end, move.parentId],
  );
  const result = await sql.query(
    `UPDATE tenant_network_places
        SET path = $3 || substr(path, length($1) + 1),
            parent_id = CASE WHEN id = $4 THEN $5::text ELSE parent_id END
      WHERE path >= $1 AND path < $2
        AND EXISTS (SELECT 1 FROM tenant_network_places m WHERE m.id = $4 AND m.path = $1)
        AND ($5::text IS NULL
             OR EXISTS (SELECT 1 FROM tenant_network_places p WHERE p.id = $5::text AND p.path = $6::text))`,
    [move.fromPath, end, move.toPath, move.id, move.parentId, move.parentPath],
  );
  return result.affectedRows ?? 0;
}

/** Write one place under a parent read `FOR SHARE`, at the path the package planned; the FK refuses a gone parent. */
async function createPlace(
  sql: SqlRunner,
  draft: Parameters<TenantPlacesPort<SqlRunner>['createPlace']>[0],
): Promise<TenantPlace> {
  if (draft.parentId !== null) {
    const { rows } = await sql.query<{ path: string }>(
      'SELECT path FROM tenant_network_places WHERE id = $1 FOR SHARE',
      [draft.parentId],
    );
    if (rows[0] !== undefined && rows[0].path !== draft.parentPath) throw new Error('the parent moved since the plan');
  }
  const id = randomUUID();
  const { rows } = await sql.query<TenantPlace>(
    `INSERT INTO tenant_network_places (id, kind, parent_id, path, name, address, code)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${COLUMNS}`,
    [id, draft.kind, draft.parentId, `${draft.parentPath ?? '/'}${id}/`, draft.name, draft.address, draft.code],
  );
  return rows[0] as TenantPlace;
}

async function written(sql: SqlRunner, statement: string, params: unknown[]): Promise<number> {
  return (await sql.query(statement, params)).affectedRows ?? 0;
}

/** The host's places port over PGlite; `tx` is PGlite's transaction, `sql` the connection for reads outside one. */
export function tenantPlacesPort(pg: SqlRunner): TenantPlacesPort<SqlRunner> {
  return {
    treeNode: (id, tx) => one(tx ?? pg, id),
    treeAncestors: async (id, tx) => {
      const self = await one(tx ?? pg, id);
      if (self === null) return [];
      const ids = self.path.slice(1, -1).split('/');
      const { rows } = await (tx ?? pg).query<TenantPlace>(
        `SELECT ${COLUMNS} FROM tenant_network_places WHERE id = ANY($1::text[])`,
        [ids],
      );
      return rows;
    },
    treeDescendants: (id, tx) => below(tx ?? pg, id),
    moveSubtree: (move, tx) => moveSubtree(tx, move),
    place: (id, tx) => one(tx ?? pg, id),
    placesBelow: (id, tx) => below(tx ?? pg, id),
    placeChildren: async (parentId, tx) =>
      (
        await (tx ?? pg).query<TenantPlace>(`SELECT ${COLUMNS} FROM tenant_network_places WHERE parent_id = $1`, [
          parentId,
        ])
      ).rows,
    addressTaken: async (address, at, tx) => {
      const { rows } = await tx.query(
        'SELECT 1 FROM tenant_network_places WHERE address = $1 AND ($2::text IS NULL OR id <> $2::text)',
        [address, at.exceptId ?? null],
      );
      return rows.length > 0;
    },
    createPlace: (draft, tx) => createPlace(tx, draft),
    renamePlace: (id, name, tx) => written(tx, 'UPDATE tenant_network_places SET name = $2 WHERE id = $1', [id, name]),
    setPlaceCode: (id, code, tx) => written(tx, 'UPDATE tenant_network_places SET code = $2 WHERE id = $1', [id, code]),
    deletePlaces: (ids, tx) => written(tx, 'DELETE FROM tenant_network_places WHERE id = ANY($1::text[])', [[...ids]]),
  };
}

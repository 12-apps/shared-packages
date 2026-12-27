/* eslint-disable test-flakiness/no-database-operations -- the database is the
   subject: the harness's membership delegate over the PUBLISHED migrations on
   a real Postgres (PGlite), a fresh one per test. */
import { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { MEMBERSHIP_SELECT, type RbacDb } from '@12-apps/rbac/server';

import { applyRbacMigrations, rbacDb } from '../src/rbac-db';

/**
 * The network team save enrols a person at the stores a store access needs
 * (FUT-8305, FUT-8306) with `membership.createMany` and
 * `membership.createManyAndReturn`, `skipDuplicates` on. The harness's
 * `RbacDb` had neither (FUT-9248), so a host-shaped binding could not run the
 * save at all.
 */
let pg: PGlite;
let db: RbacDb;

beforeEach(async () => {
  pg = new PGlite();
  await applyRbacMigrations(pg);
  db = rbacDb(pg);
});

afterEach(async () => {
  await pg.close();
});

const nina = (clientId: string) => ({ userId: 'u-nina', clientId, role: 'CUSTOMER', active: true });

describe('FUT-9248 the harness enrols a person the way the network save asks', () => {
  it('createManyAndReturn answers only the rows it created, and skips a pair already enrolled', async () => {
    const first = await db.membership.createManyAndReturn({
      data: [nina('store-a')],
      skipDuplicates: true,
      select: MEMBERSHIP_SELECT,
    });
    expect(first.map((row) => [row.userId, row.clientId, row.role, row.active])).toEqual([
      ['u-nina', 'store-a', 'CUSTOMER', true],
    ]);

    const second = await db.membership.createManyAndReturn({
      data: [nina('store-a'), nina('store-b')],
      skipDuplicates: true,
      select: MEMBERSHIP_SELECT,
    });
    expect(second.map((row) => row.clientId)).toEqual(['store-b']);
    expect(second[0]?.id).not.toBe(first[0]?.id);
  });

  it('createMany counts only the rows it created, and an empty batch writes nothing', async () => {
    await expect(
      db.membership.createMany({ data: [nina('store-a'), nina('store-b')], skipDuplicates: true }),
    ).resolves.toEqual({ count: 2 });
    await expect(
      db.membership.createMany({ data: [nina('store-b'), nina('store-c')], skipDuplicates: true }),
    ).resolves.toEqual({ count: 1 });
    await expect(db.membership.createMany({ data: [], skipDuplicates: true })).resolves.toEqual({
      count: 0,
    });
    const { rows } = await pg.query<{ client_id: string }>(
      `SELECT client_id FROM memberships WHERE user_id = 'u-nina' ORDER BY client_id`,
    );
    expect(rows.map((row) => row.client_id)).toEqual(['store-a', 'store-b', 'store-c']);
  });
});

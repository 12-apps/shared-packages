/* eslint-disable test-flakiness/no-database-operations -- the database is the
   subject: which transaction a host's grant check runs in, read from Postgres. */
import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  createTeamStore,
  PT_BR_RBAC_MESSAGES,
  type RbacRoleGrantCheckOption,
} from '@12-apps/rbac/server';

import { createHarnessBackend, type HarnessBackend } from '../src/app';
import { HARNESS_CATALOG } from '../src/rbac-catalog';
import { rbacDb } from '../src/rbac-db';
import { RBAC_TENANT_ID } from '../src/rbac-host';

/**
 * A host's own condition on a grant (`roleGrantCheck`, FUT-2434) over the
 * tarball and real SQL: the level it asks for reaches Postgres through the
 * harness's seam, and a refusal rolls the grant back. What PGlite cannot show
 * is two connections at once.
 */

let backend: HarnessBackend;
/** `transaction_isolation` at the end of each transaction the store opened. */
let levels: string[];

beforeAll(async () => {
  backend = await createHarnessBackend();
}, 120_000);

afterAll(async () => {
  await backend.close();
});

beforeEach(async () => {
  levels = [];
  const reset = await backend.app.request('/__harness/reset', { method: 'POST' });
  expect(reset.status).toBe(204);
});

/** The harness's PGlite, noting the level each transaction really ran at. */
function observed(pg: PGlite): PGlite {
  const transaction: PGlite['transaction'] = (fn) =>
    pg.transaction(async (tx) => {
      const result = await fn(tx);
      const { rows } = await tx.query<{ transaction_isolation: string }>(
        'SHOW transaction_isolation',
      );
      levels.push(rows[0]!.transaction_isolation);
      return result;
    });
  return new Proxy(pg, {
    get: (target, key) => {
      if (key === 'transaction') return transaction;
      const value: unknown = Reflect.get(target, key, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

function storeWith(roleGrantCheck?: RbacRoleGrantCheckOption['roleGrantCheck']) {
  return createTeamStore({
    db: async () => rbacDb(observed(backend.pg)),
    catalog: HARNESS_CATALOG,
    customerRole: 'PATRON',
    messages: PT_BR_RBAC_MESSAGES,
    directory: { getUsers: async () => [], searchUsers: async () => [] },
    roleGrantCheck,
  });
}

async function holdsVoluntario(userId: string): Promise<boolean> {
  const { rows } = await backend.pg.query(
    `SELECT 1 FROM membership_roles mr JOIN memberships m ON m.id = mr.membership_id
     WHERE m.user_id = $1 AND m.client_id = $2 AND mr.role_id = 'custom-voluntario'`,
    [userId, RBAC_TENANT_ID],
  );
  return rows.length > 0;
}

describe('a host check on a role grant, over real SQL', () => {
  it('runs the grant at the level the check asks for', async () => {
    const store = storeWith(async () => ({
      isolationLevel: 'Serializable',
      beforeWrite: async () => {},
    }));
    await store.grantCustomRoleToMember(RBAC_TENANT_ID, 'chef-1', 'Voluntário');
    expect(levels).toEqual(['serializable']);
    expect(await holdsVoluntario('chef-1')).toBe(true);
  });

  it('keeps the database default with no check', async () => {
    await storeWith().grantCustomRoleToMember(RBAC_TENANT_ID, 'chef-1', 'Voluntário');
    expect(levels).toEqual(['read committed']);
    expect(await holdsVoluntario('chef-1')).toBe(true);
  });

  it('writes nothing when the check refuses', async () => {
    const refusal = new Error('no room');
    const store = storeWith(async () => ({
      beforeWrite: async () => {
        throw refusal;
      },
    }));
    await expect(
      store.grantCustomRoleToMember(RBAC_TENANT_ID, 'chef-1', 'Voluntário'),
    ).rejects.toBe(refusal);
    expect(await holdsVoluntario('chef-1')).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';

import type { RbacInvitesPort } from '../invites';

import { enrolMember } from './fake-db';
import { createTestHost, memberActor } from './server-fixtures';

/**
 * FUT-8617: the store invite's `team.invite` audit entry names WHAT was
 * invited by an id, never by the invitee's e-mail. `audit_logs` is
 * append-only, so an address written there is a person's e-mail kept for the
 * whole retention window.
 */

const TENANT = 'tenant-a';
const EMAIL = 'Nova.Pessoa@Example.com';

async function inviteAudit(result: Awaited<ReturnType<RbacInvitesPort['invite']>>) {
  const h = createTestHost({
    invites: {
      invite: async () => result,
      listPending: async () => [],
      cancel: async () => undefined,
    },
  });
  await h.api.seedTenantRoles(TENANT);
  enrolMember(h.state, TENANT, 'owner-1', 'DIRECTOR');
  const post = h.api.routes.find((r) => r.method === 'POST' && r.path === '/team');
  if (!post) throw new Error('No route POST /team');
  const response = await post.handle({
    params: {},
    query: {},
    actor: memberActor(TENANT, 'owner-1'),
    body: { email: EMAIL, role: 'HEAD_LIBRARIAN' },
  });
  expect(response.status).toBe(200);
  const entries = h.audits.filter((entry) => entry.action === 'team.invite');
  const [entry] = entries;
  if (!entry || entries.length !== 1) {
    throw new Error(`expected one team.invite entry, got ${entries.length}`);
  }
  return entry;
}

/** The address in any casing, anywhere in the entry: resourceId, before, after. */
function expectNoEmail(entry: unknown) {
  const serialized = JSON.stringify(entry).toLowerCase();
  expect(serialized).not.toContain(EMAIL.toLowerCase());
  expect(serialized).not.toContain('@example.com');
}

describe('team.invite audit names an id, never the e-mail (FUT-8617)', () => {
  it('a pending invite is audited by its invite id', async () => {
    const entry = await inviteAudit({ status: 'invited', inviteId: 'inv-42' });
    expect(entry).toMatchObject({
      action: 'team.invite',
      resourceType: 'membership',
      resourceId: 'inv-42',
      after: { status: 'invited', role: 'HEAD_LIBRARIAN', customRoles: [] },
    });
    expect(entry.before).toBeUndefined();
    expectNoEmail(entry);
  });

  it('an immediate grant is audited by the account it was granted to', async () => {
    const entry = await inviteAudit({ status: 'added', userId: 'u-ana' });
    expect(entry).toMatchObject({
      resourceType: 'membership',
      resourceId: 'u-ana',
      after: { status: 'added', role: 'HEAD_LIBRARIAN', customRoles: [] },
    });
    expectNoEmail(entry);
  });

  it('a port that reports neither id gets the fixed marker, never the e-mail', async () => {
    for (const result of [
      { status: 'invited' as const },
      { status: 'added' as const },
      // An id from the other branch names nothing this write created.
      { status: 'invited' as const, userId: 'u-stray' },
      { status: 'added' as const, inviteId: 'inv-stray' },
    ]) {
      const entry = await inviteAudit(result);
      expect(entry.resourceId).toBe('invite');
      expect(entry.after).toEqual({
        status: result.status,
        role: 'HEAD_LIBRARIAN',
        customRoles: [],
      });
      expectNoEmail(entry);
    }
  });
});

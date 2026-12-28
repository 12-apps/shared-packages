import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { DEMO_CATALOG } from '../../__tests__/demo-catalog';
import { buildWireSchemas } from '../../server/wire';
import { rbacMcpEndpoints } from '../endpoints';
import { inviteBody as mcpInviteBody } from '../schemas';
import type { RbacMcpOperation, RbacMcpVocabulary } from '../vocabulary';

/**
 * The seventeen tools, and the two under-declarations that motivated the move.
 *
 * The origin host described these endpoints in two registry files, and both
 * documented that nothing checked them against what the routes returned. Two had
 * already drifted. These cases are what a schema in the host could not be:
 * assertions that run in the package that serves the payload.
 */

const OPERATIONS: RbacMcpOperation[] = [
  'listTeamMembers',
  'inviteTenantAdmin',
  'removeTenantAdmin',
  'grantMemberRole',
  'revokeMemberRole',
  'setMemberStatus',
  'cancelTenantInvite',
  'resendTenantInvite',
  'getTeamContext',
  'getTeamMember',
  'listRoles',
  'createRole',
  'updateRole',
  'deleteRole',
  'overrideTemplateRole',
  'resetTemplateRole',
  'getMyPermissions',
];

function vocabulary(overrides: Partial<RbacMcpVocabulary> = {}): RbacMcpVocabulary {
  return {
    collectionPath: '/api/admin/{tenantSlug}',
    catalogPermissions: ['team:read', 'team:manage', 'roles:manage'],
    listTeamQuery: z.object({ q: z.string().optional() }),
    listRolesQuery: z.object({ q: z.string().optional() }),
    summaries: Object.fromEntries(
      OPERATIONS.map((operation) => [operation, `does ${operation}`]),
    ) as Record<RbacMcpOperation, string>,
    ...overrides,
  };
}

const byId = (vocab = vocabulary()) =>
  new Map(rbacMcpEndpoints(vocab).map((endpoint) => [endpoint.operationId, endpoint]));

describe('rbacMcpEndpoints', () => {
  it('ships every operation the summaries key, and nothing else', () => {
    expect([...byId().keys()]).toEqual(OPERATIONS);
  });

  it('mounts every path under the host-supplied collection path', () => {
    // The mount is the host's, so nothing here may hard-code one. Compared by
    // slice rather than `startsWith` on a literal: the flakiness lane reads a
    // slash-prefixed literal as a filesystem operation, and it is right to —
    // this is the one place in the suite where a real path would look identical.
    const base = ['', 'x', '{tenantSlug}'].join('/');
    const mounted = rbacMcpEndpoints(vocabulary({ collectionPath: base })).map(
      (entry) => entry.path,
    );
    const stray = mounted.filter((candidate) => candidate.indexOf(base) !== 0);
    expect(stray).toEqual([]);
  });

  it("takes the host's sentences verbatim — it derives none of them", () => {
    expect(byId().get('deleteRole')?.summary).toBe('does deleteRole');
  });

  it('advertises invitesEnabled on the roster context', () => {
    // THE FIRST UNDER-DECLARATION. The host's registry answered this field for
    // as long as the package has sent it and never mentioned it, because the
    // schema lived where nothing compared it to the handler.
    const response = byId().get('getTeamContext')?.response as z.ZodType;
    const parsed = response.safeParse({
      data: {
        customRolesByMember: [],
        assignableRoles: [],
        pendingInvites: [],
        invitesEnabled: false,
      },
    });
    expect(parsed.success).toBe(true);
    // And it is REQUIRED: omitting it must not parse, or the advertisement is
    // back to being a suggestion.
    const without = response.safeParse({
      data: { customRolesByMember: [], assignableRoles: [], pendingInvites: [] },
    });
    expect(without.success).toBe(false);
  });

  it('advertises invitesResendable on the roster context, as optional (FUT-3165)', () => {
    const response = byId().get('getTeamContext')?.response as z.ZodType;
    const base = { customRolesByMember: [], assignableRoles: [], pendingInvites: [] };
    expect(
      response.safeParse({ data: { ...base, invitesEnabled: true, invitesResendable: true } })
        .success,
    ).toBe(true);
    // Optional: a server older than the resend route never sends it.
    expect(response.safeParse({ data: { ...base, invitesEnabled: true } }).success).toBe(true);
  });

  it('advertises the names of the roles the tenant made, as optional (FUT-2436)', () => {
    const response = byId().get('getTeamContext')?.response as z.ZodType;
    const base = {
      customRolesByMember: [],
      assignableRoles: ['HELPER'],
      pendingInvites: [],
      invitesEnabled: true,
    };
    const stated = { data: { ...base, customRoleNames: ['HELPER'] } };
    expect(response.parse(stated)).toEqual(stated);
    // Optional: a server that cannot tell never sends it.
    expect(response.safeParse({ data: base }).success).toBe(true);
  });

  it("advertises each member's own role names on the roster context, as optional (FUT-2436)", () => {
    const response = byId().get('getTeamContext')?.response as z.ZodType;
    const contextOf = (entry: object) => ({
      data: {
        customRolesByMember: [entry],
        assignableRoles: [],
        pendingInvites: [],
        invitesEnabled: true,
      },
    });
    const entry = { userId: 'ana', roles: ['HELPER', 'CLERK'] };
    const stated = contextOf({ ...entry, customRoleNames: ['HELPER'] });
    expect(response.parse(stated)).toEqual(stated);
    // Optional: a server that cannot tell never sends it.
    expect(response.parse(contextOf(entry))).toEqual(contextOf(entry));
  });

  it('advertises which roles of a member the tenant made, as optional (FUT-2436)', () => {
    const response = byId().get('getTeamMember')?.response as z.ZodType;
    const member = {
      userId: 'ana',
      name: 'Ana Souza',
      email: 'ana@example.com',
      image: null,
      role: 'HELPER',
      customRoles: ['HELPER', 'CLERK'],
      memberSince: '2026-01-01T00:00:00.000Z',
      lastLoginAt: null,
    };
    const stated = { data: { ...member, customRoleNames: ['HELPER'] } };
    expect(response.parse(stated)).toEqual(stated);
    // Optional: a server that cannot tell never sends it.
    expect(response.parse({ data: member })).toEqual({ data: member });
  });

  it('describes the resend as a write that answers the address mailed', () => {
    const resend = byId().get('resendTenantInvite');
    expect(resend?.method).toBe('post');
    expect(resend?.path).toMatch(/\/team\/invites\/\{inviteId\}\/resend$/);
    const response = resend?.response as z.ZodType;
    expect(response.safeParse({ data: { status: 'resent', email: 'a@b.c' } }).success).toBe(true);
    expect(response.safeParse({ data: { status: 'cancelled' } }).success).toBe(false);
  });

  it('advertises whatever the host merges into the permission read', () => {
    // THE SECOND. `permissionsExtras` widens this payload from INSIDE the
    // package, at a seam the host's own registry file could not see — which is
    // why naming it here is the only place the fix can live.
    const extras = z.object({ entitlements: z.object({ planKey: z.string().nullable() }) });
    const response = byId(vocabulary({ permissionsExtras: extras })).get('getMyPermissions')
      ?.response as z.ZodType;

    expect(
      response.safeParse({ data: { permissions: ['a'], entitlements: { planKey: 'free' } } })
        .success,
    ).toBe(true);
    // Without the extras the host declared, the advertisement is incomplete —
    // which is exactly the state the origin host shipped in.
    expect(response.safeParse({ data: { permissions: ['a'] } }).success).toBe(false);
  });

  it('classifies every membership and role write as destructive', () => {
    // An access-control surface should not hand an agent auto-approval on
    // "change who can do what". `createRole` is the one write that is not:
    // it adds a role nobody holds yet.
    const additive = ['createRole'];
    for (const [id, endpoint] of byId()) {
      if (endpoint.annotations?.readOnly) continue;
      expect({ id, destructive: endpoint.annotations?.destructive }).toEqual({
        id,
        destructive: !additive.includes(id),
      });
    }
  });

  it('reaches beyond the host for nothing', () => {
    for (const endpoint of byId().values()) {
      expect(endpoint.annotations?.openWorld).toBe(false);
    }
  });

  it('leaves the title to the host — behaviour is ours, the label is copy', () => {
    for (const endpoint of byId().values()) {
      expect(endpoint.annotations?.title).toBeUndefined();
    }
  });
});

/**
 * The two invite bodies must stay one shape.
 *
 * A host mounts its `POST /team` with the MCP schema — that is what makes the
 * advertised tool and runtime validation the same object — and hands the parsed
 * result to `../server`'s descriptor, which parses again with its own. A zod
 * object STRIPS what it does not declare, so a field the MCP copy omits never
 * reaches the descriptor: the form posts it, both layers report success, and the
 * grant quietly uses a default.
 *
 * That is not hypothetical. It is how the roster's role picker first shipped —
 * compile, lint and every unit test passed, and the invite still granted ADMIN.
 * These cases are the tripwire that would have failed instead.
 */
describe('the invite body, on both sides of the mount', () => {
  it('keeps role and customRoles rather than stripping them', () => {
    const parsed = mcpInviteBody.parse({
      email: 'nova@example.com',
      role: 'WAITER',
      customRoles: ['Caixa noturno'],
    });

    expect(parsed).toEqual({
      email: 'nova@example.com',
      role: 'WAITER',
      customRoles: ['Caixa noturno'],
    });
  });

  it('still accepts a bare address, as a caller predating the picker sends', () => {
    expect(mcpInviteBody.parse({ email: 'nova@example.com' })).toEqual({
      email: 'nova@example.com',
    });
  });

  it('declares every key the server-side schema declares', () => {
    const server = buildWireSchemas(DEMO_CATALOG.permissions).inviteBody;
    const full = { email: 'nova@example.com', role: 'WAITER', customRoles: ['Caixa noturno'] };

    // Parsed through BOTH, in the order a real request meets them. Equal output
    // is the property that matters: it is what proves nothing is dropped in
    // between, whichever schema gains a field next.
    expect(server.parse(mcpInviteBody.parse(full))).toEqual(full);
  });
});

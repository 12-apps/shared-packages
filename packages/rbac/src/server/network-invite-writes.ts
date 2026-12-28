/**
 * Invites over places, the WRITES (FUT-8307): one bulk upsert (send, edit,
 * resend, cancel; ADR 0248: every row judged, every problem answered, then ONE
 * act or none) and the acceptance (every access judged at acceptance time,
 * then ONE act or none).
 *
 * Each access is judged as the access save judges a grant: the role resolves
 * by the one chain rule ({@link resolveChainRoles}, R2-2) and is judged by the
 * one judge ({@link judgePlacedGrant}: the place ceiling, the owner rule, the
 * level, the roles held). Reads are bulk: one role read, one invite read and
 * one granter read per call, whatever the number of rows.
 */
import type { GovernanceCatalog } from '../governance';

import { fencedAudit, type RbacAuditEntry, type RbacAuditSink } from './audit';
import { isEmailAddress } from './email';
import { isTenantScope } from './engine';
import {
  inviteAccesses,
  inviteExpired,
  type NetworkInviteAcceptedGrant,
  type NetworkInviteAccess,
  type NetworkInviteActor,
  type NetworkInvitePlan,
  type NetworkInviteRecord,
  type RbacNetworkInvitesPort,
} from './network-invites';
import {
  belowRootOf,
  chainRoleKey,
  judgePlacedGrant,
  resolveChainRoles,
  type ChainDeps,
  type ChainGranter,
  type ChainRoleRequest,
} from './role-chain';
import type { RbacRoleGrantsCheck, RbacRoleGrantsCheckOption } from './role-grant-check';

/**
 * What the invite writes need: the chain seam, the host's invite store, the
 * rules, and the host's own condition on the grants an acceptance gives.
 */
export interface NetworkInviteDeps extends ChainDeps, RbacRoleGrantsCheckOption {
  invites: RbacNetworkInvitesPort;
  catalog: GovernanceCatalog;
  audit?: RbacAuditSink;
  now?: () => Date;
}

/**
 * Who acts, as a granter, at each scope, from the host's guards, in one read.
 * A scope missing from the answer is a place the actor does not reach.
 */
export type NetworkInviteGranters = (scopes: readonly string[]) => Promise<ReadonlyMap<string, ChainGranter>>;

/** One place's role as the wire names it. */
export interface NetworkInvitePlaceRole {
  scope: string;
  role: string;
}

/** One row of the invite upsert; `op` says its act. */
export type NetworkInviteRowInput =
  | { op: 'send'; email: string; accesses: readonly NetworkInvitePlaceRole[] }
  | { op: 'edit'; inviteId: string; accesses: readonly NetworkInvitePlaceRole[] }
  | { op: 'resend'; inviteId: string }
  | { op: 'cancel'; inviteId: string };

/** Why a row, or an acceptance, is refused. The host words each code. */
export type NetworkInviteCode =
  | 'INVALID_EMAIL'
  | 'NO_ACCESS'
  | 'DUPLICATE_EMAIL'
  | 'DUPLICATE_INVITE'
  | 'NOT_FOUND'
  | 'EXPIRED'
  | 'UNKNOWN_ROLE'
  | 'PLACE_CEILING'
  | 'OWNER_PROTECTED'
  | 'SCOPE_CEILING'
  | 'ESCALATION'
  | 'SEPARATION_OF_DUTIES';

export interface NetworkInviteProblem {
  index: number;
  code: NetworkInviteCode;
  reason: string;
}

export type NetworkInviteUpsertResult =
  | {
      ok: true;
      validateOnly: boolean;
      /** One per row; `inviteId` is null for a send not written (validateOnly). */
      results: { index: number; op: NetworkInviteRowInput['op']; inviteId: string | null }[];
    }
  | { ok: false; validateOnly: boolean; problems: NetworkInviteProblem[] };

export interface NetworkInviteUpsertInput {
  actor: NetworkInviteActor;
  granterAt: NetworkInviteGranters;
  rows: readonly NetworkInviteRowInput[];
  validateOnly?: boolean;
}

const KNOWN_CODES = new Set<string>([
  'UNKNOWN_ROLE',
  'PLACE_CEILING',
  'OWNER_PROTECTED',
  'SCOPE_CEILING',
  'ESCALATION',
  'SEPARATION_OF_DUTIES',
]);

/** The code a governance reason leads with (`CODE: …`). */
function codeOf(reason: string): NetworkInviteCode {
  const code = reason.slice(0, reason.indexOf(':'));
  return (KNOWN_CODES.has(code) ? code : 'ESCALATION') as NetworkInviteCode;
}

/** The place roles grouped by place, each role once, in the order given. */
function grouped(accesses: readonly NetworkInvitePlaceRole[]): NetworkInviteAccess[] {
  const byScope = new Map<string, string[]>();
  for (const { scope, role } of accesses) {
    const roles = byScope.get(scope) ?? [];
    if (!roles.includes(role)) roles.push(role);
    byScope.set(scope, roles);
  }
  return [...byScope].map(([scope, roles]) => ({ scope, roles }));
}

function requestsOf(accesses: readonly NetworkInviteAccess[]): ChainRoleRequest[] {
  return accesses.flatMap((access) => access.roles.map((name) => ({ name, scope: access.scope })));
}

const NO_REACH: ChainGranter = { permissions: [], reaches: false, isOwner: false };

/**
 * Judge every access: resolve each role (R2-2) and judge it at its place.
 * Answers the first refusal, or the grants each access would write.
 */
async function judgeAccesses(
  deps: NetworkInviteDeps,
  items: readonly { index: number; accesses: readonly NetworkInviteAccess[] }[],
  granters: ReadonlyMap<string, ChainGranter>,
): Promise<{ problems: NetworkInviteProblem[]; grants: Map<number, NetworkInviteAcceptedGrant[]> }> {
  const resolved = await resolveChainRoles(deps, items.flatMap((item) => requestsOf(item.accesses)));
  const problems: NetworkInviteProblem[] = [];
  const grants = new Map<number, NetworkInviteAcceptedGrant[]>();
  for (const item of items) {
    const judged = judgeRow(deps, item, resolved, granters);
    if ('problem' in judged) problems.push(judged.problem);
    else grants.set(item.index, judged.grants);
  }
  return { problems, grants };
}

/** One row's accesses, in order: the first refusal is the row's problem, else every grant it makes. */
function judgeRow(
  deps: NetworkInviteDeps,
  item: { index: number; accesses: readonly NetworkInviteAccess[] },
  resolved: Awaited<ReturnType<typeof resolveChainRoles>>,
  granters: ReadonlyMap<string, ChainGranter>,
): { problem: NetworkInviteProblem } | { grants: NetworkInviteAcceptedGrant[] } {
  const rowGrants: NetworkInviteAcceptedGrant[] = [];
  for (const request of requestsOf(item.accesses)) {
    const role = resolved.get(chainRoleKey(request)) ?? null;
    if (role === null) {
      return {
        problem: {
          index: item.index,
          code: 'UNKNOWN_ROLE',
          reason: `UNKNOWN_ROLE: no live role "${request.name}" at ${request.scope} or its root`,
        },
      };
    }
    const granter = granters.get(request.scope) ?? NO_REACH;
    const belowRoot = belowRootOf(request.scope, deps.scopeParent);
    const refusal = judgePlacedGrant({ scope: request.scope, granter, catalog: deps.catalog, belowRoot }, role);
    if (refusal) return { problem: { index: item.index, code: codeOf(refusal.reason), reason: refusal.reason } };
    rowGrants.push({ scope: request.scope, roleName: role.name, roleId: role.id, roleClientId: role.clientId });
  }
  return { grants: rowGrants };
}

/** The rows' own shape: e-mail, accesses, one row per invite and per address. */
function shapeProblems(rows: readonly NetworkInviteRowInput[]): NetworkInviteProblem[] {
  const problems: NetworkInviteProblem[] = [];
  const emails = new Set<string>();
  const inviteIds = new Set<string>();
  rows.forEach((row, index) => {
    if (row.op === 'send') {
      const email = row.email.trim().toLowerCase();
      if (!isEmailAddress(email)) problems.push({ index, code: 'INVALID_EMAIL', reason: 'INVALID_EMAIL: not an e-mail address' });
      else if (emails.has(email)) problems.push({ index, code: 'DUPLICATE_EMAIL', reason: 'DUPLICATE_EMAIL: one invite per address in a call' });
      emails.add(email);
    } else if (inviteIds.has(row.inviteId)) {
      problems.push({ index, code: 'DUPLICATE_INVITE', reason: 'DUPLICATE_INVITE: one row per invite in a call' });
    } else {
      inviteIds.add(row.inviteId);
    }
    if ((row.op === 'send' || row.op === 'edit') && row.accesses.length === 0) {
      problems.push({ index, code: 'NO_ACCESS', reason: 'NO_ACCESS: an invite gives at least one place role' });
    }
  });
  return problems;
}

/** An existing invite is the actor's only when they reach every place it gives. */
function reachesAll(record: NetworkInviteRecord, granters: ReadonlyMap<string, ChainGranter>): boolean {
  const accesses = inviteAccesses(record);
  const scopes = accesses.length > 0 ? accesses.map((access) => access.scope) : [record.clientId];
  return scopes.every((scope) => granters.get(scope)?.reaches === true);
}

/**
 * The trail says WHAT each invite gives, not merely that it moved (as the
 * store invite's `team.invite`): a send and a resend carry the accesses after,
 * an edit the accesses before and after; a cancel its id. Never the invitee's
 * e-mail: the trail is read by every manager of the place, and the invite row
 * already holds it (FUT-9248).
 */
function auditEntries(plan: NetworkInvitePlan, sent: readonly string[], records: ReadonlyMap<string, NetworkInviteRecord>): RbacAuditEntry[] {
  const at = (id: string): string => records.get(id)?.clientId ?? plan.actor.tenantId;
  const entry = (
    clientId: string,
    action: RbacAuditEntry['action'],
    resourceId: string,
    trail: Pick<RbacAuditEntry, 'before' | 'after'> = {},
  ): RbacAuditEntry => ({ clientId, action, resourceType: 'membership', resourceId, ...trail });
  const held = (id: string) => {
    const record = records.get(id);
    return { accesses: record ? inviteAccesses(record) : [] };
  };
  return [
    ...sent.map((id, i) =>
      entry(plan.actor.tenantId, 'team.invite', id, {
        after: { accesses: plan.send[i]?.accesses ?? [] },
      }),
    ),
    ...plan.edit.map(({ inviteId, accesses }) =>
      entry(at(inviteId), 'team.invite', inviteId, {
        before: held(inviteId),
        after: { accesses },
      }),
    ),
    ...plan.resend.map(({ inviteId }) => entry(at(inviteId), 'team.invite_resend', inviteId, { after: held(inviteId) })),
    ...plan.cancel.map(({ inviteId }) => entry(at(inviteId), 'team.invite_cancel', inviteId)),
  ];
}

/**
 * The invite bulk upsert: send, edit, resend and cancel, judged whole. A send
 * and an edit judge their new accesses, a resend the invite's accesses, each
 * against the ACTOR, who becomes the inviter (R-Q5: a resend re-arms every
 * grant the invite gives). Any problem refuses the call and writes nothing;
 * `validateOnly` stops there. Otherwise the host writes the plan in one act,
 * and each send, edit, resend and cancel writes one audit event.
 */
export async function upsertNetworkInvites(
  deps: NetworkInviteDeps,
  input: NetworkInviteUpsertInput,
): Promise<NetworkInviteUpsertResult> {
  const validateOnly = input.validateOnly === true;
  const { rows } = input;
  const problems = shapeProblems(rows);
  const ids = rows.flatMap((row) => (row.op === 'send' ? [] : [row.inviteId]));
  const pending = ids.length > 0 ? await deps.invites.pending(ids) : [];
  const records = new Map(pending.map((record) => [record.id, record]));

  const items = rows.flatMap((row, index) => {
    if (row.op === 'send' || row.op === 'edit') return [{ index, accesses: grouped(row.accesses) }];
    const record = row.op === 'resend' ? records.get(row.inviteId) : undefined;
    return record ? [{ index, accesses: inviteAccesses(record) }] : [];
  });
  const scopes = new Set([
    ...items.flatMap((item) => item.accesses.map((access) => access.scope)),
    ...pending.flatMap((record) => [record.clientId, ...inviteAccesses(record).map((access) => access.scope)]),
  ]);
  const granters = scopes.size > 0 ? await input.granterAt([...scopes]) : new Map<string, ChainGranter>();

  const foreign = new Set<number>();
  rows.forEach((row, index) => {
    if (row.op === 'send') return;
    const record = records.get(row.inviteId);
    if (record === undefined || !reachesAll(record, granters)) {
      foreign.add(index);
      problems.push({ index, code: 'NOT_FOUND', reason: 'NOT_FOUND: no pending invite of yours with this id' });
    }
  });
  const judged = await judgeAccesses(
    deps,
    items.filter((item) => !foreign.has(item.index)),
    granters,
  );
  problems.push(...judged.problems);
  if (problems.length > 0) {
    return { ok: false, validateOnly, problems: problems.sort((a, b) => a.index - b.index) };
  }

  const byIndex = new Map(items.map((item) => [item.index, item.accesses]));
  const plan: NetworkInvitePlan = { actor: input.actor, send: [], edit: [], resend: [], cancel: [] };
  rows.forEach((row, index) => {
    if (row.op === 'send') plan.send.push({ email: row.email.trim().toLowerCase(), accesses: byIndex.get(index) ?? [] });
    else if (row.op === 'edit') plan.edit.push({ inviteId: row.inviteId, accesses: byIndex.get(index) ?? [] });
    else plan[row.op].push({ inviteId: row.inviteId });
  });
  const sent = validateOnly ? [] : (await deps.invites.apply(plan)).sent;
  if (!validateOnly) {
    const audit = fencedAudit(deps.audit);
    for (const entry of audit ? auditEntries(plan, sent, records) : []) await audit?.(entry);
  }
  let sends = 0;
  return {
    ok: true,
    validateOnly,
    results: rows.map((row, index) => ({
      index,
      op: row.op,
      inviteId: row.op === 'send' ? (sent[sends++] ?? null) : row.inviteId,
    })),
  };
}

export interface NetworkInviteAcceptInput {
  inviteId: string;
  /** The account accepting it (the host matched the link and the address). */
  userId: string;
  /** The INVITER as a granter at each place, as of now. */
  granterAt: NetworkInviteGranters;
}

export type NetworkInviteAcceptResult =
  | { ok: true; grants: NetworkInviteAcceptedGrant[] }
  | { ok: false; code: NetworkInviteCode; reason: string };

/**
 * Accept an invite: re-read it (a cancelled or accepted invite is gone, so its
 * link no longer works), judge every access NOW with the inviter as granter,
 * and write every grant in one act. One refused access refuses the acceptance
 * and nothing is written. Each role resolves by the one chain rule, so a store
 * access links to the root's role when the store has none of its own.
 */
export async function acceptNetworkInvite(
  deps: NetworkInviteDeps,
  input: NetworkInviteAcceptInput,
): Promise<NetworkInviteAcceptResult> {
  const [record] = await deps.invites.pending([input.inviteId]);
  if (record === undefined || record.id !== input.inviteId) {
    return { ok: false, code: 'NOT_FOUND', reason: 'NOT_FOUND: no pending invite with this id' };
  }
  if (inviteExpired(record, deps.now?.() ?? new Date())) {
    return { ok: false, code: 'EXPIRED', reason: 'EXPIRED: the invite link has expired' };
  }
  const accesses = inviteAccesses(record);
  if (accesses.length === 0) {
    return { ok: false, code: 'NO_ACCESS', reason: 'NO_ACCESS: the invite gives no place role' };
  }
  const granters = await input.granterAt(accesses.map((access) => access.scope));
  const judged = await judgeAccesses(deps, [{ index: 0, accesses }], granters);
  const [problem] = judged.problems;
  if (problem) return { ok: false, code: problem.code, reason: problem.reason };
  const grants = judged.grants.get(0) ?? [];
  const check = await acceptCheckOf(deps, input.userId, grants);
  await deps.invites.accept({ inviteId: record.id, userId: input.userId, grants, ...(check ? { check } : {}) });
  return { ok: true, grants };
}

/**
 * The host's condition on an acceptance (FUT-8996), asked once before the
 * host's write with the store roles it gives the acceptor; an `org:` grant is
 * not passed, and an acceptance that gives no store role asks nothing.
 */
async function acceptCheckOf(
  deps: NetworkInviteDeps,
  userId: string,
  grants: readonly NetworkInviteAcceptedGrant[],
): Promise<RbacRoleGrantsCheck | undefined> {
  const atStores = grants
    .filter((grant) => isTenantScope(grant.scope))
    .map((grant) => ({ tenantId: grant.scope, userId, roleName: grant.roleName }));
  if (atStores.length === 0) return undefined;
  return deps.roleGrantsCheck?.(atStores);
}

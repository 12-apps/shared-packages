/**
 * Invites over places (FUT-8307): the shapes, the host's port and the READ.
 * An invite carries one or more ACCESSES, each a place (a store id, or an
 * `org:` scope) and the roles it gives there by name. The writes (send, edit,
 * resend, cancel, accept) are in `./network-invite-writes`.
 *
 * The host owns the rows (its invite table and its accesses table), the link
 * (token, term, mail) and its own columns; the package owns the rules and
 * reaches the host only through {@link RbacNetworkInvitesPort}.
 */

import type { RbacRoleGrantsCheck } from './role-grant-check';

/** One access of an invite: a place and the role names it gives there. */
export interface NetworkInviteAccess {
  /** A store id, or `org:<id>` for an access across a group or network. */
  scope: string;
  roles: readonly string[];
}

/** A pending invite as the host's store keeps it. */
export interface NetworkInviteRecord {
  id: string;
  /** The store the invite was sent from (the host's invite row owner). */
  clientId: string;
  email: string;
  /** When it was last sent: the send, or the latest resend. */
  sentAt: Date;
  /** When its link stops working; null never expires. */
  expiresAt: Date | null;
  /** Who sent it, when known: the granter its acceptance is judged as. */
  invitedBy: string | null;
  /**
   * The invite's own roles at `clientId`, as a release before access rows
   * writes them. Read only for an invite with no access row (see
   * {@link inviteAccesses}).
   */
  role: string | null;
  customRoles: readonly string[];
  /** Its access rows; empty for an invite no access was written for. */
  accesses: readonly NetworkInviteAccess[];
}

/** An invite as the team screens read it. */
export interface NetworkInviteView {
  id: string;
  email: string;
  sentAt: Date;
  expiresAt: Date | null;
  /** Its link no longer works: shown "Expirado", listed first (E-Q3). */
  expired: boolean;
  accesses: NetworkInviteAccess[];
}

/** Who acts on invites: the store they act from, and their user id. */
export interface NetworkInviteActor {
  tenantId: string;
  userId: string;
}

/** A new invite, its accesses already grouped by place. */
export interface NetworkInviteSend {
  email: string;
  accesses: NetworkInviteAccess[];
}

/**
 * Every change of one call, judged whole, for the host to write in ONE act.
 *
 * A send, an edit and a resend make `actor` the INVITER (`invitedBy` =
 * `actor.userId`): each was judged against the actor (R-Q5), and the
 * acceptance is judged against the inviter, so it is never judged as a person
 * who did not approve the invite's current accesses.
 */
export interface NetworkInvitePlan {
  actor: NetworkInviteActor;
  send: NetworkInviteSend[];
  /** The invite's accesses become exactly these; the actor becomes its inviter. */
  edit: { inviteId: string; accesses: NetworkInviteAccess[] }[];
  /** A new link and term, dated today; the old link stops working; the actor becomes its inviter. */
  resend: { inviteId: string }[];
  /** The link stops working at once; the invite is never pending again. */
  cancel: { inviteId: string }[];
}

/** One grant an accepted invite gives, its role resolved by the R2-2 rule. */
export interface NetworkInviteAcceptedGrant {
  scope: string;
  roleName: string;
  /** The role row: a store access links the member to it, wherever it is owned. */
  roleId: string;
  /** The role's owner: an `org:` grant stores it as `role_client_id`. */
  roleClientId: string | null;
}

/** What an accepted invite writes: every grant, in one act, or nothing. */
export interface NetworkInviteAcceptWrite {
  inviteId: string;
  userId: string;
  grants: NetworkInviteAcceptedGrant[];
  /**
   * The host's own condition on these grants (`roleGrantsCheck`, FUT-8996),
   * present only when the host answered one. The port runs its `beforeWrite`
   * inside the accept's transaction, at its `isolationLevel`, after the claim
   * and before the grants; when it throws, the port writes NOTHING and
   * rethrows it as it was thrown.
   */
  check?: RbacRoleGrantsCheck;
}

/**
 * The host's invite store. Each call is one read or one act: the package never
 * calls it per invite.
 */
export interface RbacNetworkInvitesPort {
  /**
   * The PENDING invites among `ids` (not accepted, not cancelled), in one
   * read, each with its access rows. An id that is not pending is left out.
   */
  pending(ids: readonly string[]): Promise<NetworkInviteRecord[]>;
  /**
   * Write the whole plan in one transaction: all of it or none. The host makes
   * each sent or resent link (token, term, mail), sets `invitedBy` to the
   * actor on every send, edit and resend, and answers the new invites' ids in
   * the order of `plan.send`. An edit, resend or cancel acts only on an invite
   * still pending in that transaction; one that is not refuses the act whole.
   */
  apply(plan: NetworkInvitePlan): Promise<{ sent: readonly string[] }>;
  /**
   * Write every grant and mark the invite accepted, in one transaction, by
   * compare-and-set: the host first claims the row only while it is still
   * pending AND unchanged since {@link RbacNetworkInvitesPort.pending} read it
   * (not cancelled, not accepted, not edited or resent since; e.g. `WHERE id
   * AND accepted_at IS NULL AND updated_at = <read>`). When the claim matches
   * no row it writes NOTHING: the grants were judged from the row as read.
   * A `write.check` runs in that same transaction, after the claim and
   * before the grants (see {@link NetworkInviteAcceptWrite.check}).
   */
  accept(write: NetworkInviteAcceptWrite): Promise<void>;
}

function unique(names: readonly string[]): string[] {
  return [...new Set(names)];
}

/**
 * The accesses an invite gives. An invite with NO access row reads as one
 * access at its own store carrying `[role, ...customRoles]`: a release before
 * FUT-8307 writes invites with no access row, and keeps doing so while it
 * still runs beside this one (the deploy window, R2-1), so the access rows are
 * never the only source.
 */
export function inviteAccesses(record: NetworkInviteRecord): NetworkInviteAccess[] {
  if (record.accesses.length > 0) {
    return record.accesses.map((access) => ({ scope: access.scope, roles: unique(access.roles) }));
  }
  const roles = unique([...(record.role === null ? [] : [record.role]), ...record.customRoles]);
  return roles.length === 0 ? [] : [{ scope: record.clientId, roles }];
}

/** Its link no longer works at `now`. */
export function inviteExpired(record: Pick<NetworkInviteRecord, 'expiresAt'>, now: Date): boolean {
  return record.expiresAt !== null && record.expiresAt.getTime() <= now.getTime();
}

/**
 * The pending invites as the screens list them (E-Q3): expired first, then the
 * newest sent DAY (the date shown, in the store's `timeZone`), and within one
 * day the e-mail A-Z, whatever the hour. `search` keeps the invites whose
 * e-mail holds it, case-insensitive (FUT-8314). A list, never a count: an
 * invite counts in no number until it is accepted.
 */
export function readNetworkInvites(
  records: readonly NetworkInviteRecord[],
  options: { now: Date; timeZone: string; search?: string },
): NetworkInviteView[] {
  const needle = options.search?.trim().toLowerCase() ?? '';
  const dayOf = new Intl.DateTimeFormat('en-CA', {
    timeZone: options.timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return records
    .filter((record) => needle === '' || record.email.toLowerCase().includes(needle))
    .map((record) => ({
      day: dayOf.format(record.sentAt),
      view: {
        id: record.id,
        email: record.email,
        sentAt: record.sentAt,
        expiresAt: record.expiresAt,
        expired: inviteExpired(record, options.now),
        accesses: inviteAccesses(record),
      },
    }))
    .sort(
      (a, b) =>
        Number(b.view.expired) - Number(a.view.expired) ||
        b.day.localeCompare(a.day) ||
        a.view.email.localeCompare(b.view.email),
    )
    .map(({ view }) => view);
}

/**
 * The pending invites as role holders, one per access, for the levels port's
 * `pendingInvites`: a level change (E-P1) or an archive (C-P5) then sees
 * every place a network invite gives the role at.
 */
export function networkInviteHolders(
  records: readonly NetworkInviteRecord[],
): { email: string; scope: string; roleNames: string[] }[] {
  return records.flatMap((record) =>
    inviteAccesses(record).map((access) => ({ email: record.email, scope: access.scope, roleNames: [...access.roles] })),
  );
}

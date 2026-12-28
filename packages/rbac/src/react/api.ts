import type { RbacResult, RbacTransport } from './transport';

/**
 * The typed wire calls the screens make (12-13) — the REST twins of the
 * `/server` descriptors, built from an `apiBase` (the host's admin mount,
 * e.g. `/api/admin/minha-loja`). Paths here and in `routes-*.ts` are ONE
 * contract; changing either alone is a drift bug.
 */

export interface RoleWire {
  id: string;
  name: string;
  description: string | null;
  permissions: readonly string[] | '*';
}

export interface RoleListRowWire extends RoleWire {
  kind: string;
  locked: boolean;
  /**
   * The role's name in the reader's language. OPTIONAL, and the grid falls back
   * to `name` when it is absent.
   *
   * Sent by the packaged `GET /roles`, which resolves it from the host's catalog
   * for the request's own locale — beside, not instead of, `name`: the name is
   * the identity the override, reset and roster links are built from. A host
   * serving this endpoint itself simply omits both and gets what it had.
   */
  displayName?: string;
  /** The sentence this row reads as — the tenant's own, or the catalog's. */
  displayDescription?: string | null;
}

export interface PaginationWire {
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  hasNextPage: boolean;
}

export interface TeamMemberWire {
  userId: string;
  /**
   * The person's BASE role, where the host's model has one.
   *
   * The empty string is a legal answer, and it is what a host whose
   * person↔role is a plain m:n sends: there is no base, only
   * {@link TeamMemberWire.roles}. Every host that has a base keeps sending it
   * here and is unaffected.
   */
  role: string;
  /**
   * EVERY role this person holds, base included.
   *
   * Optional, and absent the roster derives it as base + the context read's
   * custom roles — which is exactly what it has always rendered. A host states
   * it when its model has no base role to derive from.
   */
  roles?: readonly string[];
  email: string;
  name: string | null;
  image: string | null;
  active: boolean;
  status: 'ENABLED' | 'DISABLED';
}

export interface TeamContextWire {
  customRolesByMember: {
    userId: string;
    roles: string[];
    /**
     * Which of `roles` are the tenant's own, archived ones included, as the
     * member detail states them. Optional on the wire: a server that never
     * sends it leaves the roster on the assignable names below.
     */
    customRoleNames?: string[];
  }[];
  assignableRoles: string[];
  /**
   * The assignable roles that are the tenant's OWN, by name. Stating it also
   * says that `customRolesByMember` is complete: a role named here and missing
   * there is NOT held, even by a member whose tier has the same name.
   *
   * Optional on the wire: an older server, or a database binding that does not
   * answer a member role's `kind`, never sends it, and the role dialog then
   * reads a tier's name as held.
   */
  customRoleNames?: string[];
  pendingInvites: { id: string; email: string; role: string }[];
  invitesEnabled: boolean;
  /**
   * Whether the host's invites port can mail a pending invite a fresh link.
   * Optional on the wire: a server older than the resend route never sends it,
   * and the screen reads absent as "no" rather than offering a dead entry.
   */
  invitesResendable?: boolean;
}

/**
 * `GET /team/:userId` — the member detail behind the profile screen. A
 * PROJECTION of the roster record rather than the record: no `active`/`status`,
 * and the two timestamps as ISO strings (`memberSince` always, `lastLoginAt`
 * null until a first sign-in is recorded).
 */
export interface MemberDetailWire {
  userId: string;
  name: string | null;
  email: string;
  image: string | null;
  role: string;
  customRoles: string[];
  /**
   * Which of `customRoles` are the tenant's own. Optional on the wire: an older
   * server, or one that cannot tell, never sends it.
   */
  customRoleNames?: string[];
  memberSince: string;
  lastLoginAt: string | null;
}

/**
 * What `POST /team` answers.
 *
 * `added` means the address already had an account and the membership exists
 * NOW; `invited` means it does not, and the grant is deferred until the person
 * accepts. The screen tells them apart rather than reporting "done" either way.
 * `granted` is what this type used to claim the route sent — it never did (the
 * route forwards the invites port's `added`) — and stays in the union so a
 * host serving its own `POST /team` in that spelling still reads as a grant:
 * the screen treats every status but `invited` as one.
 *
 * `userId` is the member a live grant created, when the host's port reports it.
 * It is what lets the confirmation open that member's profile, since the
 * roster's sort may have put the new row on another page (FUT-3135).
 */
export interface InviteResultWire {
  status: 'added' | 'granted' | 'invited';
  userId?: string;
}

/**
 * The roles ONE invite grants — the base the membership takes, plus any of the
 * tenant's own roles on top.
 *
 * Both optional on the wire: a host that has not adopted the picker still calls
 * `inviteMember(email)` and its invites port keeps deciding, which is the only
 * reason this could ship as a minor.
 */
export interface InviteRoles {
  role?: string;
  customRoles?: readonly string[];
}

export interface RbacApiClient {
  myPermissions(): Promise<string[]>;
  /**
   * @param search The owned query params, already serialized (`q=x&page=2`).
   *
   * A STRING rather than an object because the URL is the query on a
   * server-driven grid: the screen forwards what the address bar holds, and a
   * shape here would have to enumerate every param the grid can emit — which
   * is the drift the origin host's two hand-kept `OWNED_PARAMS` lists were.
   */
  listRoles(search: string): Promise<{ data: RoleListRowWire[]; pagination: PaginationWire }>;
  createRole(input: {
    name: string;
    description: string | null;
    permissions: string[];
  }): Promise<RbacResult<RoleWire>>;
  updateRole(
    id: string,
    input: { name: string; description: string | null; permissions: string[] },
  ): Promise<RbacResult<RoleWire>>;
  deleteRole(id: string): Promise<RbacResult<{ status: 'deleted' }>>;
  overrideTemplate(
    name: string,
    input: { description: string | null; permissions: string[] },
  ): Promise<RbacResult<RoleWire>>;
  resetTemplate(name: string): Promise<RbacResult<{ status: 'reset' }>>;
  /** @param search As {@link RbacApiClient.listRoles}'s. */
  listTeam(search: string): Promise<{ data: TeamMemberWire[]; pagination: PaginationWire }>;
  teamContext(): Promise<TeamContextWire>;
  /** The member behind the profile screen. Rejects (404) for a non-member id. */
  getMember(userId: string): Promise<MemberDetailWire>;
  /** Grant or defer access for an e-mail address (`POST /team`). */
  inviteMember(email: string, roles?: InviteRoles): Promise<RbacResult<InviteResultWire>>;
  /** Burn a pending accountless invite. Idempotent — a stale id is a no-op. */
  cancelInvite(inviteId: string): Promise<RbacResult<{ status: string }>>;
  /**
   * Mail a pending invite a fresh link (`POST /team/invites/:inviteId/resend`).
   * The previous link stops working once the new one has gone out. Refused
   * (404) for an invite that is no longer pending, (502) when the mail could
   * not be sent — in which case nothing changed.
   */
  resendInvite(inviteId: string): Promise<RbacResult<{ status: 'resent'; email: string }>>;
  grantMemberRole(userId: string, role: string): Promise<RbacResult<{ status: string }>>;
  revokeMemberRole(userId: string, role: string): Promise<RbacResult<{ status: string }>>;
  setMemberActive(userId: string, active: boolean): Promise<RbacResult<{ status: string }>>;
  removeMember(userId: string): Promise<RbacResult<{ status: string }>>;
}

const seg = encodeURIComponent;

/** A serialized param string as a URL suffix — `''` stays `''`, never `'?'`. */
function suffix(search: string): string {
  const trimmed = search.replace(/^\?/, '');
  return trimmed ? `?${trimmed}` : '';
}

export function createRbacApiClient(
  apiBase: string,
  transport: RbacTransport,
): RbacApiClient {
  const base = apiBase.replace(/\/$/, '');
  return {
    async myPermissions() {
      const payload = await transport.get<{ data: { permissions: string[] } }>(
        `${base}/permissions`,
      );
      return payload.data.permissions;
    },
    listRoles: (search) =>
      transport.get<{ data: RoleListRowWire[]; pagination: PaginationWire }>(
        `${base}/roles${suffix(search)}`,
      ),
    createRole: (input) => transport.send(`${base}/roles`, 'POST', input),
    updateRole: (id, input) => transport.send(`${base}/roles/${seg(id)}`, 'PATCH', input),
    deleteRole: (id) => transport.send(`${base}/roles/${seg(id)}`, 'DELETE'),
    overrideTemplate: (name, input) =>
      transport.send(`${base}/roles/templates/${seg(name)}`, 'PUT', input),
    resetTemplate: (name) =>
      transport.send(`${base}/roles/templates/${seg(name)}`, 'DELETE'),
    listTeam: (search) =>
      transport.get<{ data: TeamMemberWire[]; pagination: PaginationWire }>(
        `${base}/team${suffix(search)}`,
      ),
    async teamContext() {
      const payload = await transport.get<{ data: TeamContextWire }>(`${base}/team/context`);
      return payload.data;
    },
    async getMember(userId) {
      const payload = await transport.get<{ data: MemberDetailWire }>(
        `${base}/team/${seg(userId)}`,
      );
      return payload.data;
    },
    inviteMember: (email, roles) =>
      transport.send(`${base}/team`, 'POST', {
        email,
        // Spread rather than sent as `undefined`: the body schema treats the
        // keys as absent-or-valid, and a literal `undefined` survives neither
        // `JSON.stringify` nor a strict parse the same way on both sides.
        ...(roles?.role ? { role: roles.role } : {}),
        ...(roles?.customRoles?.length ? { customRoles: [...roles.customRoles] } : {}),
      }),
    cancelInvite: (inviteId) =>
      transport.send(`${base}/team/invites/${seg(inviteId)}`, 'DELETE'),
    resendInvite: (inviteId) =>
      transport.send(`${base}/team/invites/${seg(inviteId)}/resend`, 'POST'),
    grantMemberRole: (userId, role) =>
      transport.send(`${base}/team/${seg(userId)}/roles`, 'POST', { role }),
    revokeMemberRole: (userId, role) =>
      transport.send(`${base}/team/${seg(userId)}/roles/${seg(role)}`, 'DELETE'),
    setMemberActive: (userId, active) =>
      transport.send(`${base}/team/${seg(userId)}/status`, 'PATCH', { active }),
    removeMember: (userId) => transport.send(`${base}/team/${seg(userId)}`, 'DELETE'),
  };
}

/**
 * An audit event this surface emits through the host's sink. `team.role_set`
 * is no longer one: the `PATCH /team/:userId` swap that wrote it went in
 * FUT-2440, so a host that still labels it does so for its historic rows.
 */
export interface RbacAuditEntry {
  clientId: string;
  action:
    | 'governance.reject'
    | 'role.create'
    | 'role.update'
    | 'role.delete'
    | 'team.role_grant'
    | 'team.role_revoke'
    | 'team.member_remove'
    | 'team.member_status'
    | 'team.invite'
    | 'team.invite_cancel'
    | 'team.invite_resend';
  resourceType: 'role' | 'membership' | 'governance';
  resourceId: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

/** Host audit sink. The package FENCES every call ({@link fencedAudit}), so a
 * failing sink can never turn the write it reports — or a governance DENIAL —
 * into a 500; the entry is simply lost, which is why a host wanting a
 * complete trail should also persist inside its own transaction (the
 * @12-apps/audit ticket owns that seam). */
export type RbacAuditSink = (entry: RbacAuditEntry) => Promise<void> | void;

/**
 * The fence around the host's sink: every store/governance call site reports
 * through this wrapper, so an audit failure is swallowed rather than escaping
 * AFTER the guarded write already committed (a 500 for a write that
 * succeeded, with no entry to show for it — the worst of both).
 */
export function fencedAudit(sink: RbacAuditSink | undefined): RbacAuditSink | undefined {
  if (!sink) return undefined;
  return async (entry) => {
    try {
      await sink(entry);
    } catch {
      // Deliberately silent: the security outcome (the write, or the denial)
      // stands; the host owns its sink's health.
    }
  };
}

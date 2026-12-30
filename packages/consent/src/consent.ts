import { randomUUID } from "node:crypto";

/**
 * A buyer's marketing consent at one store (LGPD art. 7º, I). The
 * rules:
 *
 * - **Per (user, store, channel)**: consenting at store A says nothing about B.
 * - **Only from the person's own session**: the routes that call {@link grantMarketingConsent}
 *   refuse an impersonated caller and the MCP body has no such field; staff
 *   never grant for a buyer.
 * - **Unticked never revokes.** Only an explicit act revokes: the account switch,
 *   the mail's link, the one-click header.
 * - **Idempotent both ways.** A grant of an active consent writes nothing (its
 *   `granted_at` is kept); a revoke of a revoked one writes nothing (its
 *   `revoked_at` keeps its FIRST value). So neither leaves a second audit row.
 * - **Every grant and revoke leaves an audit row**, with the wording id, in the
 *   same transaction.
 *
 * Two statements each at most (the upsert or update, and the audit), so the
 * checkout's ticked box costs +2 and the unsubscribe link 2.
 */

export type ConsentSource = "SIGNUP" | "CHECKOUT" | "ACCOUNT";
export type RevokeSource = "ACCOUNT" | "UNSUBSCRIBE_LINK" | "LIST_UNSUBSCRIBE";

/** The caller's transaction, as far as this package runs SQL on it. */
export interface ConsentTx {
  $queryRaw<T>(query: TemplateStringsArray, ...values: unknown[]): PromiseLike<T>;
}

interface ConsentAct {
  userId: string;
  clientId: string;
  now?: Date;
  userAgent?: string | null;
}

/** One grant or revoke, as the host's audit log keeps it. */
export interface ConsentAuditRow {
  userId: string;
  clientId: string;
  action: "GRANT" | "REVOKE";
  source: string;
  wordingVersion: string;
  userAgent: string | null;
  createdAt: Date;
}

/** The two reads, on the host's client. */
export interface ConsentReads {
  marketingConsent: {
    findFirst(args: {
      where: { userId: string; clientId: string; channel: "EMAIL"; revokedAt: null };
      select: { id: true };
    }): PromiseLike<{ id: string } | null>;
    findMany(args: {
      where: { userId: string; channel: "EMAIL" };
      orderBy: { updatedAt: "desc" };
      select: { revokedAt: true; client: { select: { slug: true; name: true; marketingConsentEnabled: true } } };
    }): PromiseLike<{ revokedAt: Date | null; client: { slug: string; name: string; marketingConsentEnabled: boolean } }[]>;
  };
}

/** What the reads ask of the host. */
export interface ConsentReadPorts {
  reads(): Promise<ConsentReads>;
  /** Does this store ask for marketing consent? */
  gateOn(clientId: string): Promise<boolean>;
}

/** What the writes ask of the host. */
export interface ConsentWritePorts<TTx extends ConsentTx> {
  /** Runs the work in one transaction of the host's; a throw undoes it. */
  transaction<T>(work: (tx: TTx) => Promise<T>): Promise<T>;
  /** Writes the audit row on the SAME transaction as the consent. */
  audit(tx: TTx, row: ConsentAuditRow): Promise<unknown>;
  /** The ids of the sentences the buyer grants and withdraws with. */
  wording: { grant: string; revoke: string };
}

async function audit<TTx extends ConsentTx>(ports: ConsentWritePorts<TTx>, tx: TTx, act: ConsentAct, action: "GRANT" | "REVOKE", source: string, now: Date): Promise<void> {
  await ports.audit(tx, {
    userId: act.userId,
    action,
    source,
    clientId: act.clientId,
    wordingVersion: action === "GRANT" ? ports.wording.grant : ports.wording.revoke,
    userAgent: act.userAgent?.slice(0, 512) ?? null,
    createdAt: now,
  });
}

/**
 * Record a consent: a new row, or a revoked one re-granted (same row,
 * `revoked_at` cleared, `granted_at` now, the new source). An ACTIVE consent is
 * left exactly as it is. True when this call granted.
 */
export async function grantMarketingConsent<TTx extends ConsentTx>(
  ports: ConsentWritePorts<TTx>,
  act: ConsentAct & { source: ConsentSource },
): Promise<boolean> {
  const now = act.now ?? new Date();
  return ports.transaction(async (tx) => {
    // ON CONFLICT … WHERE revoked: an active row matches nothing, returns
    // nothing and writes nothing, in this one statement.
    const rows = await tx.$queryRaw<{ id: string }[]>`
      INSERT INTO marketing_consents (id, user_id, client_id, channel, granted_at, source, wording_version, updated_at)
      VALUES (${randomUUID()}, ${act.userId}, ${act.clientId}, 'EMAIL', ${now}, ${act.source}, ${ports.wording.grant}, ${now})
      ON CONFLICT (user_id, client_id, channel) DO UPDATE
        SET granted_at = EXCLUDED.granted_at, source = EXCLUDED.source, wording_version = EXCLUDED.wording_version,
            revoked_at = NULL, revoked_source = NULL, updated_at = EXCLUDED.updated_at
        WHERE marketing_consents.revoked_at IS NOT NULL
      RETURNING id`;
    if (rows.length === 0) return false;
    await audit(ports, tx, act, "GRANT", act.source, now);
    return true;
  });
}

/**
 * Withdraw a consent. Only an ACTIVE one is touched, so `revoked_at` keeps its
 * first value and a second revoke writes no audit. True when this call revoked.
 * Never gated by the store's switch: revoking is always possible.
 */
export async function revokeMarketingConsent<TTx extends ConsentTx>(
  ports: ConsentWritePorts<TTx>,
  act: ConsentAct & { source: RevokeSource },
): Promise<boolean> {
  const now = act.now ?? new Date();
  return ports.transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      UPDATE marketing_consents
         SET revoked_at = ${now}, revoked_source = ${act.source}, updated_at = ${now}
       WHERE user_id = ${act.userId} AND client_id = ${act.clientId} AND channel = 'EMAIL' AND revoked_at IS NULL
      RETURNING id`;
    if (rows.length === 0) return false;
    await audit(ports, tx, act, "REVOKE", act.source, now);
    return true;
  });
}

/** Is this buyer's e-mail consent at this store active right now? */
export async function isMarketingConsentActive(ports: Pick<ConsentReadPorts, "reads">, userId: string, clientId: string): Promise<boolean> {
  const reads = await ports.reads();
  const row = await reads.marketingConsent.findFirst({
    where: { userId, clientId, channel: "EMAIL", revokedAt: null },
    select: { id: true },
  });
  return row !== null;
}

/**
 * Should the box be drawn for this buyer at this store? Never while the
 * store's gate is off (0 statements: the gate is kept configuration), and
 * never to someone who already consented (one unique lookup): asking again for
 * what was given is noise, and an unticked box must not read as a revoke.
 * An anonymous visitor (`userId` null) is asked whenever the gate is on.
 */
export async function marketingConsentAsk(ports: ConsentReadPorts, clientId: string, userId: string | null): Promise<boolean> {
  if (!(await ports.gateOn(clientId))) return false;
  if (userId === null) return true;
  return !(await isMarketingConsentActive(ports, userId, clientId));
}

/** One row of the buyer's account list. */
export interface AccountConsentRow {
  tenantSlug: string;
  storeName: string;
  granted: boolean;
}

/**
 * The buyer's consents, one per store where a row exists (a revoked one
 * included, so it can be granted again), newest first. One statement. A store
 * whose gate is now off still lists an ACTIVE consent, so it can always be
 * revoked; a revoked one there is left out, since it could not be re-granted.
 */
export async function listAccountConsents(ports: Pick<ConsentReadPorts, "reads">, userId: string): Promise<AccountConsentRow[]> {
  const reads = await ports.reads();
  const rows = await reads.marketingConsent.findMany({
    where: { userId, channel: "EMAIL" },
    orderBy: { updatedAt: "desc" },
    select: { revokedAt: true, client: { select: { slug: true, name: true, marketingConsentEnabled: true } } },
  });
  return rows
    .filter((row) => row.revokedAt === null || row.client.marketingConsentEnabled)
    .map((row) => ({ tenantSlug: row.client.slug, storeName: row.client.name, granted: row.revokedAt === null }));
}

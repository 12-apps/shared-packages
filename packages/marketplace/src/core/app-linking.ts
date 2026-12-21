import { listMarketplaceIntegrations, type MarketplaceIntegrationView } from "./integration";
import { appCredentialsOf, sealAppLink } from "./link-store";
import type { LinkFailure, LinkRefusalCode } from "./linking";
import type { AppLinkCallContext, LinkedMerchant, MarketplaceAppLinking, MarketplaceLinkAttemptDelegate } from "./linking-port";
import { MarketplaceMerchantTakenError, guardMerchantClaim, isUniqueViolation } from "./merchant-claim";
import type { EngineContext, MarketplaceDb } from "./ports";
import type { MarketplaceProvider } from "./types";

/**
 * Linking a store through the software's CENTRALIZED app (FUT-5798).
 *
 * The store authorizes the app on the marketplace's portal. From then on the
 * app's own client-credentials token lists that store among the ones it may
 * act for, and the store picks its own from the list: no code to type, nothing
 * to paste, no token of the store's. The linked connection talks to the
 * marketplace with the app's token, and the app's one webhook brings its orders.
 *
 * Between Conectar and the pick, the store has an ATTEMPT open (the
 * `marketplace_link_attempts` row): it lives {@link ATTEMPT_MINUTES} minutes,
 * renewed by every read the screen makes, and ends with Cancelar, a pick, or
 * its expiry. While it is open the host's periodic job asks the list
 * ({@link sweepAppLinks}) and records when it first showed a store this one
 * may pick (`seenAt`), so the screen ticks itself through a realtime hint and
 * never polls. A store another store's live connection holds is listed as
 * `taken`, and is never a store this one may pick.
 */

type Environment = "SANDBOX" | "PRODUCTION";

/** How long an attempt lives without a read: the portal's authorization can take ten minutes to reach the app. */
export const ATTEMPT_MINUTES = 30;
/** How often the list is asked while an attempt waits, at most. */
export const CHECK_EVERY_SECONDS = 30;

/** A centralized linking in progress, as a person sees it. */
export interface AppLinkPendingView {
  /** Where the store authorizes the app. */
  portalUrl: string;
  expiresAt: Date;
  /** When the app's list first showed a store this one may pick; null while waiting. */
  seenAt: Date | null;
  /** When the list was last asked; null before the first check. */
  checkedAt: Date | null;
}

interface AttemptRow {
  clientId: string;
  provider: string;
  environment: string;
  verifier: string;
  expiresAt: Date;
  seenAt?: Date | null;
  checkedAt?: Date | null;
  /** The page this attempt opens (FUT-7703: the adapter's per-attempt page, when it gives one). */
  verificationUrl?: string;
  /** When the attempt, and its page, were opened. */
  createdAt?: Date;
}

interface Ready {
  linking: MarketplaceAppLinking;
  attempts: MarketplaceLinkAttemptDelegate;
  call: AppLinkCallContext;
  environment: Environment;
}

const refused = (code: LinkRefusalCode, status: number | null = null, message: string | null = null): LinkFailure => ({
  kind: "refused",
  code,
  status,
  message,
});

const keyOf = (clientId: string, provider: string) => ({ clientId_provider: { clientId, provider } });
const environmentOf = (value: string | undefined): Environment => (value === "SANDBOX" ? "SANDBOX" : "PRODUCTION");

/** Whether this marketplace links through a centralized app here. */
export function hasAppLinking(ctx: EngineContext, provider: MarketplaceProvider): boolean {
  return ctx.registry.get(provider)?.appLinking !== undefined;
}

/** What a centralized linking call needs, or null when it is unavailable here. */
async function readyOf(ctx: EngineContext, provider: MarketplaceProvider, environment: Environment): Promise<Ready | null> {
  const linking = ctx.registry.get(provider)?.appLinking;
  if (!linking) return null;
  const attempts = (await ctx.ports.db()).marketplaceLinkAttempt;
  if (!attempts) return null;
  const app = await appCredentialsOf(ctx, provider, environment);
  if (!app) return null;
  const call = { http: ctx.ports.http, credentials: app, environment, now: ctx.ports.clock.now(), tokens: ctx.tokens };
  return { linking, attempts, call, environment };
}

const pendingOf = (linking: MarketplaceAppLinking, row: AttemptRow): AppLinkPendingView => ({
  // A per-attempt page is the attempt's own (FUT-7703); otherwise the static portal, as ever.
  portalUrl: linking.portalUrlFor && row.verificationUrl ? row.verificationUrl : linking.portalUrl,
  expiresAt: row.expiresAt,
  seenAt: row.seenAt ?? null,
  checkedAt: row.checkedAt ?? null,
});

const isLive = (row: AttemptRow | null, now: Date): row is AttemptRow => row !== null && row.expiresAt.getTime() > now.getTime();
const renewed = (now: Date): Date => new Date(now.getTime() + ATTEMPT_MINUTES * 60_000);

async function liveAttempt(ready: Ready, clientId: string, provider: string): Promise<AttemptRow | null> {
  const row = (await ready.attempts.findUnique({ where: keyOf(clientId, provider) })) as AttemptRow | null;
  return isLive(row, ready.call.now) ? row : null;
}

/** The merchant ids another store's live connection holds, among `ids`. */
async function takenAmong(db: MarketplaceDb, clientId: string, provider: string, ids: readonly string[]): Promise<Set<string>> {
  const held = await heldBy(db, provider, ids);
  return new Set([...held].flatMap(([merchantId, holder]) => (holder === clientId ? [] : [merchantId])));
}

/** The app's list, each store judged `taken` or not, with its address when asked. */
async function listFor(
  ctx: EngineContext,
  ready: Ready,
  input: { clientId: string; provider: string; addresses: boolean },
): Promise<LinkedMerchant[] | LinkFailure> {
  const listed = await ready.linking.merchants(ready.call);
  if (listed.kind === "retry") return listed;
  if (listed.kind === "refused") return refused("MARKETPLACE_REFUSED", listed.status, listed.message);
  const taken = await takenAmong(await ctx.ports.db(), input.clientId, input.provider, listed.value.map((merchant) => merchant.id));
  const judged = listed.value.map((merchant) => ({ ...merchant, taken: taken.has(merchant.id) }));
  if (!input.addresses) return judged;
  return withAddresses(ready, judged);
}

/** How many merchant details one list asks at once. */
const ADDRESS_CONCURRENCY = 4;

/**
 * Each store this one may pick, with its address line; a taken store is shown
 * by name only and costs no call. An address is a courtesy: one that does not
 * answer leaves the card with the name and the id.
 */
async function withAddresses(ready: Ready, judged: LinkedMerchant[]): Promise<LinkedMerchant[]> {
  const out = judged.map((merchant) => ({ ...merchant, address: null as string | null }));
  const queue = out.filter((merchant) => merchant.taken !== true);
  const worker = async (): Promise<void> => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const answer = await ready.linking.address(ready.call, next.id).catch(() => null);
      next.address = answer?.kind === "ok" ? answer.value : null;
    }
  };
  await Promise.all(Array.from({ length: ADDRESS_CONCURRENCY }, worker));
  return out;
}

const pickable = (merchants: readonly LinkedMerchant[]): boolean => merchants.some((merchant) => merchant.taken !== true);

/** Stamp a check on the attempt: renewed, asked now, and seen now if this is the first list with a store to pick. */
async function stamp(ready: Ready, row: AttemptRow, canPick: boolean, renew: boolean): Promise<AttemptRow> {
  const now = ready.call.now;
  const seen = row.seenAt ?? (canPick ? now : null);
  const data = { checkedAt: now, seenAt: seen, ...(renew ? { expiresAt: renewed(now) } : {}) };
  // Only the attempt that was read: a Cancelar or a new Conectar meanwhile is left as it is.
  await ready.attempts.updateMany?.({ where: { clientId: row.clientId, provider: row.provider, verifier: row.verifier }, data });
  return { ...row, ...data };
}

/** Whether this store can link through the app, and its attempt in progress, asked again when its last check is stale. */
export async function appLinkState(
  ctx: EngineContext,
  input: { clientId: string; provider: MarketplaceProvider; environment?: Environment },
): Promise<{ available: boolean; pending: AppLinkPendingView | null }> {
  const ready = await readyOf(ctx, input.provider, input.environment ?? "PRODUCTION");
  if (!ready) return { available: false, pending: null };
  const row = await liveAttempt(ready, input.clientId, input.provider);
  if (!row) return { available: true, pending: null };
  // Every read of a live attempt renews it: a store that leaves the card open keeps being checked (R2).
  // A host with no periodic job (an inline driver) still sees the authorization arrive on the screen's next read.
  const stale = row.seenAt == null && (row.checkedAt == null || ready.call.now.getTime() - row.checkedAt.getTime() >= CHECK_EVERY_SECONDS * 1000);
  const listed = stale ? await listFor(ctx, ready, { ...input, addresses: false }) : null;
  // An automatic check that fails changes nothing on the screen but the renewal (FUT-5798 E15).
  const checked = Array.isArray(listed) ? await stamp(ready, row, pickable(listed), true) : await renew(ready, row);
  return { available: true, pending: pendingOf(ready.linking, await withFreshPage(ctx, ready, checked)) };
}

/** Renew a live attempt read with no list asked: only that attempt, as {@link stamp} does. */
async function renew(ready: Ready, row: AttemptRow): Promise<AttemptRow> {
  const data = { expiresAt: renewed(ready.call.now) };
  await ready.attempts.updateMany?.({ where: { clientId: row.clientId, provider: row.provider, verifier: row.verifier }, data });
  return { ...row, ...data };
}

/**
 * The page a new attempt opens: the adapter's per-attempt page (FUT-7703),
 * asked now, or the static portal. A refusal, a lost answer or a page that is
 * not https is the failure that opens no attempt.
 */
async function attemptPage(ready: Ready): Promise<string | LinkFailure> {
  if (!ready.linking.portalUrlFor) return ready.linking.portalUrl;
  const answer = await ready.linking.portalUrlFor(ready.call).catch(
    (error: unknown): LinkFailure => ({ kind: "retry", reason: error instanceof Error ? error.message : String(error) }),
  );
  if (answer.kind === "retry") return answer;
  if (answer.kind === "refused") return refused("MARKETPLACE_REFUSED", answer.status, answer.message);
  if (!isHttps(answer.value)) return refused("MARKETPLACE_REFUSED", null, "the authorization page is not https");
  return answer.value;
}

function isHttps(url: string): boolean {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * The attempt with a page still valid (FUT-7703): a per-attempt page older
 * than the adapter's `portalUrlLifeMs` is asked again and stored on THAT
 * attempt. A renewal that fails keeps the old page, logged, for the next read.
 */
async function withFreshPage(ctx: EngineContext, ready: Ready, row: AttemptRow): Promise<AttemptRow> {
  const life = ready.linking.portalUrlLifeMs;
  if (!ready.linking.portalUrlFor || life === undefined || !row.createdAt) return row;
  const now = ready.call.now;
  if (now.getTime() - row.createdAt.getTime() < life) return row;
  const page = await attemptPage(ready);
  if (typeof page !== "string") {
    ctx.ports.logger.warn(`marketplace.link: ${row.provider} authorization page of ${row.clientId} not renewed: ${page.kind === "retry" ? page.reason : page.code}`);
    return row;
  }
  const data = { verificationUrl: page, verificationUrlComplete: page, createdAt: now };
  await ready.attempts.updateMany?.({ where: { clientId: row.clientId, provider: row.provider, verifier: row.verifier }, data });
  return { ...row, ...data };
}

/**
 * Open (or open again) this store's attempt: Conectar, Reconectar. Asks the
 * marketplace nothing, unless the adapter gives each attempt its own page
 * (FUT-7703): then that page is asked first, and its failure opens nothing.
 */
export async function startAppLink(
  ctx: EngineContext,
  input: { clientId: string; provider: MarketplaceProvider; environment?: Environment },
): Promise<{ kind: "started"; pending: AppLinkPendingView } | LinkFailure> {
  const environment = input.environment ?? "PRODUCTION";
  const ready = await readyOf(ctx, input.provider, environment);
  if (!ready) return refused("UNAVAILABLE");
  const portal = await attemptPage(ready);
  if (typeof portal !== "string") return portal;
  const row = {
    environment,
    // No secret travels in a centralized link: the column keeps a fresh nonce, so each attempt tells itself from a later one.
    verifier: ctx.ports.secrets.seal(`app-link:${globalThis.crypto.randomUUID()}`),
    userCode: "",
    verificationUrl: portal,
    verificationUrlComplete: portal,
    expiresAt: renewed(ready.call.now),
    seenAt: null,
    checkedAt: null,
    // A per-attempt page's age is its attempt's: a Reconectar opens both anew (FUT-7703).
    ...(ready.linking.portalUrlFor ? { createdAt: ready.call.now } : {}),
  };
  await ready.attempts.upsert({
    where: keyOf(input.clientId, input.provider),
    create: { clientId: input.clientId, provider: input.provider, ...row },
    update: row,
  });
  return { kind: "started", pending: pendingOf(ready.linking, { clientId: input.clientId, provider: input.provider, ...row }) };
}

/**
 * The stores this one may pick, asked of the marketplace now: the screen's
 * first read, "Já autorizei · verificar agora", and every read after a hint.
 * Renews the attempt and records when the authorization was first seen. With
 * no attempt open (a store choice reopened on a linked connection), it lists
 * and stamps nothing.
 */
export async function checkAppLink(
  ctx: EngineContext,
  input: { clientId: string; provider: MarketplaceProvider; environment?: Environment },
): Promise<{ kind: "checked"; pending: AppLinkPendingView | null; merchants: LinkedMerchant[] } | LinkFailure> {
  const attempts = (await ctx.ports.db()).marketplaceLinkAttempt;
  const stored = attempts ? ((await attempts.findUnique({ where: keyOf(input.clientId, input.provider) })) as AttemptRow | null) : null;
  const environment = input.environment ?? environmentOf(stored?.environment);
  const ready = await readyOf(ctx, input.provider, environment);
  if (!ready) return refused("UNAVAILABLE");
  const merchants = await listFor(ctx, ready, { ...input, addresses: true });
  if (!Array.isArray(merchants)) return merchants;
  const row = isLive(stored, ready.call.now) ? await stamp(ready, stored, pickable(merchants), true) : null;
  return { kind: "checked", pending: row ? pendingOf(ready.linking, await withFreshPage(ctx, ready, row)) : null, merchants };
}

/** Cancelar: end this store's attempt. Nothing else changes; a linked connection stays linked. */
export async function cancelAppLink(ctx: EngineContext, input: { clientId: string; provider: MarketplaceProvider }): Promise<void> {
  const attempts = (await ctx.ports.db()).marketplaceLinkAttempt;
  await attempts?.deleteMany({ where: { clientId: input.clientId, provider: input.provider } });
}

/**
 * The periodic check: every attempt still alive and not yet seen, whose last
 * check is older than {@link CHECK_EVERY_SECONDS}, asks the app's list once
 * per marketplace and environment. Answers the stores whose authorization was
 * seen by this pass, for the host to hint their screens. A list that does not
 * answer leaves every attempt as it was, for the next pass.
 */
export async function sweepAppLinks(
  ctx: EngineContext,
  input: { half?: boolean } = {},
): Promise<{ seen: { clientId: string; provider: string }[]; waiting: number }> {
  const attempts = (await ctx.ports.db()).marketplaceLinkAttempt;
  if (!attempts?.findMany) return { seen: [], waiting: 0 };
  const now = ctx.ports.clock.now();
  const rows = await dueAttempts(attempts, now);
  const seen: { clientId: string; provider: string }[] = [];
  for (const group of groupByApp(rows).values()) seen.push(...(await sweepGroup(ctx, group)));
  for (const store of seen) ctx.ports.publishLinkSeen?.(store.clientId, store.provider);
  // The schedule ticks each minute; the half-minute pass is queued by the tick itself, only while a store waits.
  if (!input.half && rows.length > seen.length) await queueHalfPass(ctx, now);
  return { seen, waiting: rows.length - seen.length };
}

/** The attempts a pass checks: alive, not seen, last asked over 30 s ago; the oldest expiries first. */
async function dueAttempts(attempts: MarketplaceLinkAttemptDelegate, now: Date): Promise<AttemptRow[]> {
  const due = new Date(now.getTime() - CHECK_EVERY_SECONDS * 1000);
  return (await attempts.findMany!({
    where: { expiresAt: { gte: now }, seenAt: null, OR: [{ checkedAt: null }, { checkedAt: { lt: due } }] },
    orderBy: { expiresAt: "asc" },
    take: SWEEP_BATCH,
  })) as AttemptRow[];
}

/** The attempts by marketplace and environment: one app, one list. */
function groupByApp(rows: readonly AttemptRow[]): Map<string, AttemptRow[]> {
  const groups = new Map<string, AttemptRow[]>();
  for (const row of rows) {
    const key = `${row.provider}:${environmentOf(row.environment)}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  return groups;
}

/**
 * One app's pass: ONE list, whatever the number of stores waiting. A store may
 * pick when the list holds a store nobody holds, or one it holds itself.
 */
async function sweepGroup(ctx: EngineContext, group: readonly AttemptRow[]): Promise<{ clientId: string; provider: string }[]> {
  const first = group[0]!;
  const ready = await readyOf(ctx, first.provider, environmentOf(first.environment));
  const listed = ready ? await ready.linking.merchants(ready.call) : null;
  if (!ready || listed?.kind !== "ok") return [];
  const held = await heldBy(await ctx.ports.db(), first.provider, listed.value.map((merchant) => merchant.id));
  const anyFree = listed.value.some((merchant) => !held.has(merchant.id));
  const holders = new Set(held.values());
  const seen: { clientId: string; provider: string }[] = [];
  for (const row of group) {
    const checked = await stamp(ready, row, anyFree || holders.has(row.clientId), false);
    if (checked.seenAt) seen.push({ clientId: row.clientId, provider: row.provider });
  }
  return seen;
}

/** The job that runs the check: each minute, and once more half a minute later while a store waits. */
export const MARKETPLACE_LINK_CHECK_JOB = "marketplace.link-check";

async function queueHalfPass(ctx: EngineContext, now: Date): Promise<void> {
  const minute = Math.floor(now.getTime() / 60_000);
  const outcome = await ctx.ports.enqueue.enqueue(MARKETPLACE_LINK_CHECK_JOB, { half: true }, {
    dedupeKey: `${MARKETPLACE_LINK_CHECK_JOB}:${minute}`,
    delayMs: CHECK_EVERY_SECONDS * 1000,
  });
  if (!outcome.enqueued) ctx.ports.logger.warn(`${MARKETPLACE_LINK_CHECK_JOB}: the half-minute pass was not queued (${outcome.reason ?? "no reason"})`);
}

/** How many waiting attempts one pass checks: the oldest expiries first, the rest on the next pass. */
const SWEEP_BATCH = 200;

/** Which store's live connection holds each of `ids`, in one read. */
async function heldBy(db: MarketplaceDb, provider: string, ids: readonly string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = (await db.marketplaceIntegration.findMany({
    where: { provider, externalMerchantId: { in: [...ids] }, archivedAt: null },
    select: { clientId: true, externalMerchantId: true },
  })) as { clientId: string; externalMerchantId: string | null }[];
  return new Map(rows.flatMap((row) => (row.externalMerchantId ? [[row.externalMerchantId, row.clientId] as const] : [])));
}

/** Write the picked store's connection: LINKED, VERIFIED, unarchived (audited), the attempt removed. */
async function savePick(
  ctx: EngineContext,
  input: { clientId: string; provider: string; merchantId: string; actorId: string | null },
  environment: Environment,
): Promise<void> {
  const now = ctx.ports.clock.now();
  await ctx.ports.transaction(async (db) => {
    const existing = (await db.marketplaceIntegration.findUnique({
      where: keyOf(input.clientId, input.provider),
      select: { archivedAt: true },
    })) as { archivedAt: Date | null } | null;
    const data = {
      credentials: sealAppLink(ctx),
      authMode: "LINKED",
      environment,
      status: "VERIFIED",
      lastVerifiedAt: now,
      archivedAt: null,
      externalMerchantId: input.merchantId,
    };
    await db.marketplaceIntegration.upsert({
      where: keyOf(input.clientId, input.provider),
      create: { clientId: input.clientId, provider: input.provider, ackSlaSeconds: ctx.ports.defaultAckSlaSeconds, enabled: true, ...data },
      update: data,
    });
    if (existing?.archivedAt) {
      await ctx.ports.audit.record(
        { clientId: input.clientId, actorId: input.actorId, action: "marketplace.integration.unarchive", provider: input.provider, reason: "linked again", at: now },
        db,
      );
    }
    await db.marketplaceLinkAttempt?.deleteMany({ where: { clientId: input.clientId, provider: input.provider } });
  });
}

/**
 * Conectar esta loja: this store is `merchantId`. Refused when the app's list
 * does not hold it (UNKNOWN_MERCHANT) or another store's live connection does
 * (MERCHANT_TAKEN, re-checked here and by the unique index for the race).
 */
export async function selectAppMerchant(
  ctx: EngineContext,
  input: { clientId: string; provider: MarketplaceProvider; merchantId: string; actorId?: string | null },
): Promise<{ kind: "selected"; integration: MarketplaceIntegrationView } | LinkFailure> {
  const attempts = (await ctx.ports.db()).marketplaceLinkAttempt;
  const stored = attempts ? ((await attempts.findUnique({ where: keyOf(input.clientId, input.provider) })) as AttemptRow | null) : null;
  const environment = environmentOf(stored?.environment);
  const ready = await readyOf(ctx, input.provider, environment);
  if (!ready) return refused("UNAVAILABLE");
  const merchants = await listFor(ctx, ready, { ...input, addresses: false });
  if (!Array.isArray(merchants)) return merchants;
  const merchant = merchants.find((candidate) => candidate.id === input.merchantId);
  if (!merchant) return refused("UNKNOWN_MERCHANT");
  if (merchant.taken) return refused("MERCHANT_TAKEN");
  const pick = { clientId: input.clientId, provider: input.provider, merchantId: input.merchantId, actorId: input.actorId ?? null };
  const taken = await guardMerchantClaim(ctx, pick, () => savePick(ctx, pick, environment)).then(
    () => false,
    (error: unknown) => {
      if (error instanceof MarketplaceMerchantTakenError || isUniqueViolation(error)) return true;
      throw error;
    },
  );
  if (taken) return refused("MERCHANT_TAKEN");
  ctx.ports.publishChanged(input.clientId);
  const [view] = await listMarketplaceIntegrations(ctx, input.clientId, { providers: [input.provider] });
  if (!view) throw new Error(`The ${input.provider} connection of ${input.clientId} was not saved.`);
  return { kind: "selected", integration: view };
}

import type { OutboundResult } from "./adapter";
import { askFailedAgain, leaveFailedToTheSweep } from "./category-removal-asks";
import { removalCallsOf, removalHost } from "./category-removal-store";
import { askIfBehind } from "./category-sync";
import { renamesInPlace } from "./category-updates";
import { listMarketplaceIntegrations, readOutboundConnection, saveMarketplaceIntegration, type MarketplaceIntegrationView, type SaveMarketplaceIntegrationInput } from "./integration";
import { CredentialsUnopenedError } from "./link-store";
import type { AfterLinkAdapter } from "./linking-port";
import { guardMerchantClaim } from "./merchant-claim";
import type { EngineContext } from "./ports";

/**
 * What a marketplace has to be told once a store is connected (FUT-7710):
 * queued when the connection comes on, sent by the `marketplace.after-link`
 * job. The connection never waits on it and never falls because of it.
 */

export const MARKETPLACE_AFTER_LINK_JOB = "marketplace.after-link";

/** The first wait between two tries; each later one is twice the one before. */
export const AFTER_LINK_BACKOFF_MS = 60_000;

/** The longest wait of a marketplace's that is carried: past it, the job goes at its own pace. */
const LONGEST_WAIT_MS = 60 * 60_000;

/** The job's payload: identifiers only. */
export interface AfterLinkJobPayload {
  clientId: string;
  provider: string;
}

export type AfterLinkOutcome = { kind: "skipped"; reason: string } | { kind: "done" } | { kind: "failed" };

/** Thrown so the queue retries. */
export class AfterLinkRetryError extends Error {
  constructor(message: string, readonly retryAfterMs?: number) {
    super(message);
    this.name = "AfterLinkRetryError";
  }
}

const afterLinkOf = (ctx: EngineContext, provider: string): AfterLinkAdapter["afterLink"] => ctx.registry.get(provider)?.afterLink;

const isOn = (view: MarketplaceIntegrationView): boolean => view.enabled && view.connected && view.archivedAt === null;

/** Whether categories are removed on this marketplace, and this host records it. */
const removesCategories = async (ctx: EngineContext, provider: string): Promise<boolean> =>
  removalCallsOf(ctx, provider) !== null && removalHost(ctx, await ctx.ports.db()) !== null;

/**
 * Queue what the marketplace must hear of a connection that is on: the
 * categories renamed while it was not (FUT-7684), and, in the after-link job,
 * the ones removed (FUT-7685) and the adapter's own word. The removals are read
 * in the job: the save must cost the same with none and with many of them.
 * A refused enqueue is logged, and only then the removals that failed are
 * left to the outbound sweep, with no enqueue each; the adapter's word waits for the store to be
 * connected or switched on again.
 */
export async function connectionCameOn(ctx: EngineContext, clientId: string, view: MarketplaceIntegrationView): Promise<void> {
  if (!isOn(view)) return;
  await askIfBehind(ctx, { clientId, provider: view.provider });
  if (!afterLinkOf(ctx, view.provider) && !(await removesCategories(ctx, view.provider))) return;
  const payload: AfterLinkJobPayload = { clientId, provider: view.provider };
  const dedupeKey = `${MARKETPLACE_AFTER_LINK_JOB}:${view.provider}:${clientId}:${ctx.ports.clock.now().getTime()}`;
  const outcome = await ctx.ports.enqueue.enqueue(MARKETPLACE_AFTER_LINK_JOB, payload, { dedupeKey });
  if (outcome.enqueued) return;
  ctx.ports.logger.error(`${MARKETPLACE_AFTER_LINK_JOB}: ${view.provider} for ${clientId} was not queued (${outcome.reason ?? "no reason"})`);
  await leaveFailedToTheSweep(ctx, payload);
}

/**
 * Whether a save connected the store: credentials saved, a connection that was
 * off (or archived) now on, or one now naming another store at the marketplace.
 */
export function cameOn(before: MarketplaceIntegrationView | undefined, after: MarketplaceIntegrationView, credentialsSaved: boolean): boolean {
  if (!isOn(after)) return false;
  return credentialsSaved || !before || !isOn(before) || before.externalMerchantId !== after.externalMerchantId;
}

/** Save one connection, then queue what its marketplace must hear of it. */
export async function saveConnection(ctx: EngineContext, input: SaveMarketplaceIntegrationInput): Promise<MarketplaceIntegrationView> {
  const credentialsSaved = input.credentials !== undefined;
  // What it was is read only where the answer depends on it.
  const heard = afterLinkOf(ctx, input.provider) !== undefined || renamesInPlace(ctx, await ctx.ports.db(), input.provider);
  const [before] =
    heard && !credentialsSaved
      ? await listMarketplaceIntegrations(ctx, input.clientId, { providers: [input.provider], includeArchived: true })
      : [];
  const after = await guardMerchantClaim(ctx, { ...input, merchantId: input.externalMerchantId }, async () =>
    saveMarketplaceIntegration(ctx, input, await ctx.ports.db()),
  );
  if (cameOn(before, after, credentialsSaved)) await connectionCameOn(ctx, input.clientId, after);
  return after;
}

/** The call itself, once: credentials that do not open are a final no, and any other failed read is thrown for the queue. */
async function tell(ctx: EngineContext, payload: AfterLinkJobPayload, call: NonNullable<AfterLinkAdapter["afterLink"]>): Promise<OutboundResult | null> {
  const [view] = await listMarketplaceIntegrations(ctx, payload.clientId, { providers: [payload.provider] });
  if (!view || !isOn(view)) return null;
  const connection = await readOutboundConnection(ctx, payload.clientId, payload.provider).catch((error: unknown) => {
    if (error instanceof CredentialsUnopenedError) return undefined;
    ctx.ports.logger.error(`${MARKETPLACE_AFTER_LINK_JOB}: ${payload.provider} for ${payload.clientId}: the connection could not be read`, error);
    throw error;
  });
  if (connection === undefined) return { kind: "refused", status: 0, message: "the connection could not be opened", own: true };
  return connection && call({ http: ctx.ports.http, tokens: ctx.tokens, now: ctx.ports.clock.now(), ...connection });
}

/** The marketplace's wait, when it is longer than the job's own and not out of reach: never sooner than the job would. */
function waitOf(retryAfterMs: number | undefined, attempt: number): number | undefined {
  const own = AFTER_LINK_BACKOFF_MS * 2 ** (attempt - 1);
  return retryAfterMs !== undefined && retryAfterMs > own && retryAfterMs <= LONGEST_WAIT_MS ? retryAfterMs : undefined;
}

/**
 * Ask again for the category removals that failed, then tell the marketplace
 * (the job's body). Throws {@link AfterLinkRetryError}
 * for a retryable answer before the last attempt. A failure is logged and
 * changes nothing of the connection.
 */
export async function runAfterLink(ctx: EngineContext, payload: AfterLinkJobPayload, attempt: { attempt: number; maxAttempts: number }): Promise<AfterLinkOutcome> {
  // On every try: what an earlier one asked for is no longer FAILED.
  await askFailedAgain(ctx, payload);
  const call = afterLinkOf(ctx, payload.provider);
  if (!call) return { kind: "done" };
  const result = await tell(ctx, payload, call);
  if (!result) return { kind: "skipped", reason: "the store is not connected, or switched off" };
  if (result.kind === "accepted") return { kind: "done" };
  const who = `${payload.provider} for ${payload.clientId}`;
  if (result.kind === "retry" && attempt.attempt < attempt.maxAttempts) {
    throw new AfterLinkRetryError(`${who}: ${result.reason}`, waitOf(result.retryAfterMs, attempt.attempt));
  }
  const why = result.kind === "refused" ? `refused ${result.status}: ${result.message}` : `no answer after ${attempt.maxAttempts} tries: ${result.reason}`;
  ctx.ports.logger.error(`${MARKETPLACE_AFTER_LINK_JOB}: ${who} ${why}`);
  return { kind: "failed" };
}

import type { AdapterCallContext, MarketplaceAcknowledgement, MarketplaceAdapter } from "./adapter";
import { deliverySettings, resolveDeliveryOwner } from "./delivery-owner";
import type { MarketplaceEventsPolling } from "./events-polling-port";
import { environmentOf } from "./integration";
import { appCredentialsOf, isAppLinkBlob } from "./link-store";
import { normalizeEvent, processDelivery } from "./pipeline";
import type { EngineContext } from "./ports";
import type { MarketplaceProvider } from "./types";

/**
 * The events poll (FUT-7392): every 30 s, the pending events of every store
 * linked through the software's own app, read from the marketplace beside its
 * webhook. Each event goes through the SAME door as a webhook delivery (the
 * shared owner lookup, then the inbox, whose unique `(provider, eventId)` drops
 * the copy the other door already brought), and EVERY polled id is then
 * acknowledged, the unclaimed and the repeated ones included: an event left
 * unacknowledged is served again on the next poll.
 *
 * A store linked through its own credentials, or through the distributed
 * app's per-store tokens, is not polled: the app's token speaks only for the
 * stores that authorized the centralized app.
 */

/** What one pass did, summed over every marketplace and environment. */
export interface EventsPollSummary {
  /** Events the marketplace served. */
  polled: number;
  /** Event ids it took the acknowledgment of. */
  acknowledged: number;
  /** Calls (poll or acknowledgment) that failed, and events that could not be recorded; the next pass tries again. */
  failed: number;
}

type Environment = "SANDBOX" | "PRODUCTION";

interface LinkedRow {
  environment: string;
  credentials: string;
  externalMerchantId: string | null;
}

interface Pollable {
  adapter: MarketplaceAdapter;
  polling: MarketplaceEventsPolling;
  acknowledgement: MarketplaceAcknowledgement;
}

/** The merchants of every live connection linked through the centralized app, by environment. */
async function linkedMerchants(ctx: EngineContext, provider: MarketplaceProvider): Promise<Map<Environment, string[]>> {
  const db = await ctx.ports.db();
  const rows = (await db.marketplaceIntegration.findMany({
    where: { provider, authMode: "LINKED", archivedAt: null, externalMerchantId: { not: null } },
    select: { environment: true, credentials: true, externalMerchantId: true },
  })) as LinkedRow[];
  const groups = new Map<Environment, string[]>();
  for (const row of rows) {
    if (!row.externalMerchantId || !isAppLinkBlob(ctx, row.credentials)) continue;
    const environment = environmentOf(row.environment);
    const merchants = groups.get(environment) ?? [];
    if (!merchants.includes(row.externalMerchantId)) merchants.push(row.externalMerchantId);
    groups.set(environment, merchants);
  }
  return groups;
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let at = 0; at < items.length; at += Math.max(size, 1)) out.push(items.slice(at, at + Math.max(size, 1)));
  return out;
}

/**
 * One poll of these merchants. A 403 naming merchants the app may not poll
 * (a store that withdrew its authorization) refuses the whole call: polled
 * once more without them, and logged.
 */
async function pollMerchants(
  ctx: EngineContext,
  call: AdapterCallContext,
  provider: MarketplaceProvider,
  polling: MarketplaceEventsPolling,
  merchantIds: readonly string[],
): Promise<readonly unknown[] | null> {
  let asked = merchantIds;
  for (let round = 0; round < 2 && asked.length > 0; round += 1) {
    const result = await polling.poll(call, asked);
    if (result.kind === "events") return result.events;
    if (result.kind === "unauthorized") {
      ctx.ports.logger.warn(`marketplace.events-poll: ${provider} may not poll ${result.merchantIds.join(", ")}; polled without them`);
      asked = asked.filter((id) => !result.merchantIds.includes(id));
      continue;
    }
    ctx.ports.logger.warn(
      `marketplace.events-poll: ${provider} poll failed: ` + (result.kind === "retry" ? result.reason : `${result.status} ${result.message}`),
    );
    return null;
  }
  return asked.length === 0 ? [] : null;
}

/** The store a polled event belongs to, through the webhook's own lookup; a connection whose key will not open is logged. */
async function ownerOf(ctx: EngineContext, provider: MarketplaceProvider, externalMerchantId: string | null) {
  const owner = await resolveDeliveryOwner(ctx, provider, externalMerchantId);
  // A store whose key will not open keeps the event, unacted (settings null): the retry sweep ingests it once it opens.
  if (owner?.unavailable !== undefined) {
    ctx.ports.logger.error(`marketplace.events-poll: ${provider} connection of ${owner.clientId} unavailable: ${String(owner.unavailable)}`);
  }
  return owner;
}

/** Record one polled event exactly as the app's webhook records a delivery. */
async function recordPolled(ctx: EngineContext, pollable: Pollable, provider: MarketplaceProvider, payload: unknown): Promise<void> {
  if (pollable.adapter.presence?.(payload)) return;
  const event = normalizeEvent(ctx, provider, payload);
  if (!event) {
    ctx.ports.logger.warn(`marketplace.events-poll: ${provider} event did not normalize; acknowledged all the same`);
    return;
  }
  const owner = await ownerOf(ctx, provider, event.externalMerchantId);
  const outcome = await processDelivery(ctx, {
    clientId: owner?.clientId ?? null,
    event,
    payload,
    settings: deliverySettings(owner?.target ?? null),
  });
  if (outcome.kind === "failed") ctx.ports.logger.warn(`marketplace.events-poll: ${provider} event ${event.eventId} failed: ${outcome.reason}`);
}

/**
 * Deliver one chunk's events, each on its own: an event that cannot be recorded
 * (the owner lookup or the inbox write threw) is logged and counted, and its id
 * is left OUT of the acknowledgment, so the marketplace serves it again; the
 * others are still delivered and acknowledged (FUT-7392 round 1).
 */
async function deliverAll(
  ctx: EngineContext,
  pollable: Pollable,
  provider: MarketplaceProvider,
  events: readonly unknown[],
): Promise<{ ids: string[]; failed: number }> {
  const ids = new Set<string>();
  let failed = 0;
  for (const payload of events) {
    const id = pollable.polling.eventId(payload);
    try {
      await recordPolled(ctx, pollable, provider, payload);
    } catch (error) {
      failed += 1;
      ctx.ports.logger.error(`marketplace.events-poll: ${provider} event ${id ?? "(no id)"} not recorded; left unacknowledged: ${String(error)}`);
      continue;
    }
    if (id !== null) ids.add(id);
  }
  return { ids: [...ids], failed };
}

/** Acknowledge these ids, in batches; the inbox rows that hold them are stamped. Answers how many were taken, and the failed calls. */
async function acknowledgeAll(
  ctx: EngineContext,
  call: AdapterCallContext,
  provider: MarketplaceProvider,
  acknowledgement: MarketplaceAcknowledgement,
  ids: readonly string[],
): Promise<{ acknowledged: number; failed: number }> {
  let acknowledged = 0;
  let failed = 0;
  for (const batch of chunks(ids, acknowledgement.batchSize)) {
    const result = await acknowledgement.send(call, batch);
    if (result.kind !== "accepted") {
      failed += 1;
      ctx.ports.logger.warn(
        `marketplace.events-poll: ${provider} acknowledgment of ${batch.length} event(s) failed; served again next poll: ` +
          (result.kind === "retry" ? result.reason : `${result.status} ${result.message}`),
      );
      continue;
    }
    acknowledged += batch.length;
    const db = await ctx.ports.db();
    await db.marketplaceInboxEvent.updateMany({
      where: { provider, eventId: { in: batch }, acknowledgedAt: null },
      data: { acknowledgedAt: ctx.ports.clock.now() },
    });
  }
  return { acknowledged, failed };
}

/** Poll one marketplace in one environment, deliver what came, and acknowledge every id. */
async function pollGroup(
  ctx: EngineContext,
  provider: MarketplaceProvider,
  environment: Environment,
  merchants: readonly string[],
  pollable: Pollable,
): Promise<EventsPollSummary> {
  const summary: EventsPollSummary = { polled: 0, acknowledged: 0, failed: 0 };
  const app = await appCredentialsOf(ctx, provider, environment).catch((error: unknown) => {
    ctx.ports.logger.error(`marketplace.events-poll: ${provider} ${environment} app credentials unavailable: ${String(error)}`);
    return null;
  });
  if (!app) return summary;
  const call: AdapterCallContext = { http: ctx.ports.http, credentials: app, environment, tokens: ctx.tokens, now: ctx.ports.clock.now() };
  for (const asked of chunks(merchants, pollable.polling.merchantsPerCall)) {
    const events = await pollMerchants(ctx, call, provider, pollable.polling, asked);
    if (events === null) {
      summary.failed += 1;
      continue;
    }
    summary.polled += events.length;
    const delivered = await deliverAll(ctx, pollable, provider, events);
    summary.failed += delivered.failed;
    if (delivered.ids.length === 0) continue;
    const acked = await acknowledgeAll(ctx, call, provider, pollable.acknowledgement, delivered.ids);
    summary.acknowledged += acked.acknowledged;
    summary.failed += acked.failed;
  }
  return summary;
}

function add(summary: EventsPollSummary, done: EventsPollSummary): void {
  summary.polled += done.polled;
  summary.acknowledged += done.acknowledged;
  summary.failed += done.failed;
}

/** One marketplace, in every environment it has stores linked through the app in. */
async function pollProvider(ctx: EngineContext, provider: MarketplaceProvider, pollable: Pollable): Promise<EventsPollSummary> {
  const summary: EventsPollSummary = { polled: 0, acknowledged: 0, failed: 0 };
  for (const [environment, merchants] of await linkedMerchants(ctx, provider)) {
    add(summary, await pollGroup(ctx, provider, environment, merchants, pollable));
  }
  return summary;
}

/**
 * One pass of the `marketplace.events-poll` job, over every marketplace that
 * polls. Never throws for a marketplace's answer, nor for one event that
 * cannot be recorded (counted in `failed`, left unacknowledged).
 */
export async function pollEvents(ctx: EngineContext): Promise<EventsPollSummary> {
  const summary: EventsPollSummary = { polled: 0, acknowledged: 0, failed: 0 };
  for (const provider of ctx.registry.providers()) {
    const adapter = ctx.registry.get(provider);
    const polling = adapter?.eventsPolling;
    const acknowledgement = adapter?.acknowledgement;
    if (!adapter || !polling || !acknowledgement) continue;
    add(summary, await pollProvider(ctx, provider, { adapter, polling, acknowledgement }));
  }
  return summary;
}

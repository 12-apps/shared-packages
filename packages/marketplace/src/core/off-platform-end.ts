import { OFF_PLATFORM_REASON } from "./fetch-order";
import type { EngineContext } from "./ports";
import type { NormalizedEvent } from "./types";

/**
 * The end of an off-platform order whose event does not say it is one
 * (FUT-8992): no one may guess, so the engine asks what it already recorded of
 * that order. An order it holds as a marketplace sale, or knows nothing of,
 * keeps its event as it came.
 */

/**
 * How far back an order's own events are read: a courier's run ends the day it
 * starts, and the bound keeps the read on the inbox's `(status, received_at)`
 * index, the table having none on the order.
 */
const OFF_PLATFORM_LOOKBACK_MS = 3 * 24 * 60 * 60 * 1000;

/** Every state an inbox row can be in: the index starts at the status. */
const EVERY_STATUS = ["PENDING", "PROCESSED", "FAILED", "IGNORED"];

/** Whether the engine recorded, in any event of this store's order, that it was placed off the platform. */
async function knownOffPlatform(ctx: EngineContext, clientId: string, event: NormalizedEvent): Promise<boolean> {
  const order = { clientId, provider: event.provider, externalOrderId: event.externalOrderId };
  const db = await ctx.ports.db();
  // Ingested, so placed on the marketplace.
  if (await db.marketplaceAcceptance.findFirst({ where: order, select: { id: true } })) return false;
  const rows = (await db.marketplaceInboxEvent.findMany({
    where: {
      ...order,
      status: { in: EVERY_STATUS },
      receivedAt: { gte: new Date(ctx.ports.clock.now().getTime() - OFF_PLATFORM_LOOKBACK_MS) },
    },
    select: { payload: true, error: true },
  })) as { payload: unknown; error: string | null }[];
  return rows.some((row) => {
    // What a fetched order said is kept as its row's reason (`./fetch-order.ts`).
    if (row.error === OFF_PLATFORM_REASON) return true;
    const recorded = ctx.registry.get(event.provider)?.normalize(row.payload);
    return recorded?.offPlatform === true || recorded?.order?.offPlatform === true;
  });
}

/**
 * The payload to offer the host as a Shipping event, or null when this event
 * is not one. An end that does not say where its order was placed is completed
 * by the adapter's Shipping module once the order is known as off-platform.
 */
export async function shippingPayload(
  ctx: EngineContext,
  clientId: string,
  event: NormalizedEvent,
  payload: unknown,
): Promise<{ payload: unknown } | null> {
  const end = ctx.registry.get(event.provider)?.shipping?.unstatedOffPlatformEnd?.(payload) ?? null;
  if (end !== null && (await knownOffPlatform(ctx, clientId, event))) return { payload: end };
  return event.shipping ? { payload } : null;
}

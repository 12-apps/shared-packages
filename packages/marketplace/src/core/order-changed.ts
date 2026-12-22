import type { FetchOrderResult } from "./adapter";
import { settleInboxEvent } from "./inbox";
import type { EngineContext } from "./ports";
import type { NormalizedEvent, NormalizedMarketplaceOrder } from "./types";

/**
 * An order the marketplace changed after giving it (FUT-7710): it cancelled a
 * part of it. The adapter flags the event (`orderChanged`), the fetch job
 * reads the order again (`./fetch-order.ts`), and the host is handed it whole
 * through `onOrderChanged`. Nothing here cancels an order: only the
 * marketplace's own cancellation does.
 */

/** An order that ended here is not told of a change. */
const LIVE: ReadonlySet<string> = new Set(["AWAITING", "ACCEPTED"]);

/**
 * Whether the event's order has to be read from the marketplace: one it
 * announces, or one it changed, for a host that binds `onOrderChanged`. With
 * no host to tell, a change is recorded and nothing is read.
 */
export function bodyIsOwed(ctx: EngineContext, event: NormalizedEvent): boolean {
  if (event.orderToFetch === true) return true;
  return event.orderChanged === true && ctx.ports.order.onOrderChanged !== undefined;
}

/** What telling the host came to. `retry`: the host did not take it, and the row is still owed. */
export type OrderChangeOutcome =
  | { kind: "changed"; orderId: string }
  | { kind: "skipped"; reason: string }
  | { kind: "retry"; reason: string };

/** Why there is nothing to tell, when the read of a changed order found it cancelled, or every item of it. */
export function nothingLeftOf(event: NormalizedEvent, result: FetchOrderResult): string | null {
  return event.orderChanged && result.kind === "refused" && result.nothingLeft ? result.message : null;
}

/** Settle a change nobody is told of, so the reconciliation does not read it again. */
export async function ignoreOrderChange(ctx: EngineContext, inboxId: string, reason: string): Promise<{ kind: "skipped"; reason: string }> {
  await settleInboxEvent(ctx, inboxId, "IGNORED", reason);
  return { kind: "skipped", reason };
}

/** Hand the host an order it already has, as the marketplace states it now. */
export async function tellOrderChanged(
  ctx: EngineContext,
  input: { inboxId: string; clientId: string; order: NormalizedMarketplaceOrder },
): Promise<OrderChangeOutcome> {
  const { inboxId, clientId, order } = input;
  const db = await ctx.ports.db();
  const held = (await db.marketplaceAcceptance.findFirst({
    where: { clientId, provider: order.provider, externalOrderId: order.externalOrderId },
    select: { orderId: true, status: true },
  })) as { orderId: string; status: string } | null;
  if (!held) return ignoreOrderChange(ctx, inboxId, "the changed order is not this store's");
  if (!LIVE.has(held.status)) return ignoreOrderChange(ctx, inboxId, `the changed order is ${held.status}`);
  try {
    await ctx.ports.order.onOrderChanged?.(clientId, held.orderId, order);
  } catch (error) {
    return { kind: "retry", reason: `the host did not take the change: ${error instanceof Error ? error.message : String(error)}` };
  }
  await settleInboxEvent(ctx, inboxId, "PROCESSED");
  return { kind: "changed", orderId: held.orderId };
}

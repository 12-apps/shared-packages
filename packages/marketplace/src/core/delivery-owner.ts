import type { IngestSettings } from "./ingest";
import { resolveIngestionTarget, type IngestionTarget } from "./integration";
import { resolveTenantByMerchant } from "./merchant-claim";
import type { EngineContext } from "./ports";
import type { MarketplaceProvider } from "./types";

/**
 * Whose a delivery naming a merchant is, and with which settings it is acted
 * on: ONE lookup, shared by the app's webhook and the events poll (FUT-7392),
 * so the two doors of the same event can never attribute it differently.
 */

/**
 * The store whose single live connection holds the merchant, and that
 * connection: null when it is gone, and `unavailable` (with the error) when
 * its credentials do not open.
 */
export interface DeliveryOwner {
  clientId: string;
  target: IngestionTarget | null;
  unavailable?: unknown;
}

/**
 * The owner of a delivery naming `merchantId`, or null when no single live
 * connection holds it (the only case a genuine delivery is recorded with no
 * store). Never throws for the store's credentials: `unavailable` says so.
 */
export async function resolveDeliveryOwner(
  ctx: EngineContext,
  provider: MarketplaceProvider,
  merchantId: string | null,
): Promise<DeliveryOwner | null> {
  const clientId = merchantId === null ? null : await resolveTenantByMerchant(ctx, provider, merchantId);
  if (!clientId) return null;
  try {
    return { clientId, target: await resolveIngestionTarget(ctx, clientId, provider) };
  } catch (error) {
    return { clientId, target: null, unavailable: error };
  }
}

/**
 * The settings a delivery is acted on with. A DISABLED connection still stores
 * its deliveries and ingests nothing (null): the retry sweep ingests them if
 * the store turns it back on.
 */
export function deliverySettings(target: IngestionTarget | null): IngestSettings | null {
  return target?.enabled
    ? { autoAccept: target.autoAccept, ackSlaSeconds: target.ackSlaSeconds, followStatus: target.followStatus }
    : null;
}

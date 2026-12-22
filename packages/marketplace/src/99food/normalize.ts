import type { NormalizedMarketplaceOrder } from "../core/types";
import { normalizeOpenDeliveryOrderAs } from "../open-delivery/normalize";

/**
 * The 99Food adapter's ORDER reader: still Open Delivery v1.7.1's
 * (`../open-delivery/normalize.ts`), stamped with 99Food's provider id, until
 * FUT-7707 reads the Open Platform's own order. Its events are `./webhook.ts`.
 */

/** The provider id 99Food is registered under. Uppercase: the column's CHECK holds that shape. */
export const NINETY_NINE_FOOD_PROVIDER = "NINETY_NINE_FOOD";

/** Normalize one `Order` (see `normalizeOpenDeliveryOrderAs`). Null when it carries no id or no line. */
export function normalizeOpenDeliveryOrder(
  order: unknown,
  options: { missingStreetNumber: string },
): NormalizedMarketplaceOrder | null {
  return normalizeOpenDeliveryOrderAs(NINETY_NINE_FOOD_PROVIDER, order, options);
}

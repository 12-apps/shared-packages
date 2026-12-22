import type { CancellationReason, MarketplaceAdapter } from "../core/adapter";
import { parseJsonSafeIntegers } from "../core/json-safe-integers";
import type { MarketplaceLogger } from "../core/ports";
import {
  openDeliveryConfirm,
  openDeliveryRequestCancellation,
  openDeliveryStatus,
} from "../open-delivery/orders";
import { OPEN_DELIVERY_ITEM_UNAVAILABLE } from "../open-delivery/reasons";
import { NINETY_NINE_FOOD_REASON_CODES, type NinetyNineFoodAdapterCopy } from "./copy";
import { ninetyNineFoodFetchOrder } from "./fetch-order";
import { NINETY_NINE_FOOD_PROVIDER, type NinetyNineFoodOrderOptions } from "./normalize";
import { ninetyNineFoodDialect } from "./outbound";
import { openDeliveryAvailability } from "./pause";
import { NINETY_NINE_FOOD_SIGNATURE_HEADER, normalizeNinetyNineFoodEvent, verifyNinetyNineFoodSignature } from "./webhook";

/**
 * `@12-apps/marketplace/99food` — 99Food, as one adapter on the engine.
 *
 * 99Food's API is its own Open Platform, not Open Delivery (FUT-6196). This
 * adapter is moving onto it: `./client.ts` and `./token.ts` are its call and
 * its per-store token (FUT-7704), `./webhook.ts` its deliveries (FUT-7706),
 * and `./normalize.ts` and `./fetch-order.ts` its orders (FUT-7707). The order
 * calls, the status steps and the pause are still Open Delivery v1.7.1
 * (`../open-delivery/`, shared with Keeta), and have never been seen to work
 * against 99Food; FUT-7708 and FUT-7709 replace them.
 *
 * The engine reaches it only through the {@link MarketplaceAdapter} port, and
 * registering it is the whole cost:
 *
 * ```ts
 * import { createNinetyNineFoodAdapter } from "@12-apps/marketplace/99food";
 * import { NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR } from "@12-apps/marketplace/99food/pt-BR";
 *
 * createMarketplaceEngine({
 *   …ports,
 *   adapters: [
 *     createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_PT_BR }),
 *     createNinetyNineFoodAdapter({ copy: NINETY_NINE_FOOD_ADAPTER_COPY_PT_BR }),
 *   ],
 * });
 * ```
 *
 * Its webhook is the engine's: the app's one address, `POST
 * /webhooks/marketplace/NINETY_NINE_FOOD` (the store is `app_shop_id`), and a
 * store's own, `POST /webhooks/marketplace/:tenantSlug/NINETY_NINE_FOOD`.
 */

export { NINETY_NINE_FOOD_PROVIDER } from "./normalize";

/** How long 99Food may take to answer a cancellation request. ESTIMATED: the spec names no deadline. */
export const NINETY_NINE_FOOD_CANCELLATION_ANSWER_WINDOW_MS = 5 * 60_000;

/**
 * Where "open it on 99Food" goes: the merchant portal. The portal's root
 * answers the sign-up page. No per-order deep link is known.
 */
export const NINETY_NINE_FOOD_PORTAL_URL = "https://merchant.99app.com/pt-BR/manager";

/** 99Food serves `pickedUp` for a take-out (v1.7.1). */
const STATUS = openDeliveryStatus({ takeoutPickedUp: true });

export interface NinetyNineFoodAdapterConfig {
  /** The words the adapter needs: reason labels and the missing-number text. Required. */
  copy: NinetyNineFoodAdapterCopy;
  /**
   * OPTIONAL, off by default. Offer the store pause (FUT-4851) through Open
   * Delivery's `merchantStatus`, a store-wide switch with no id: a store the
   * owner also closed by hand on 99Food during the kitchen's pause is opened
   * with it. A host turns this on knowing that.
   */
  pauseByStoreSwitch?: boolean;
  /**
   * OPTIONAL. Warned when an order names a `pay_channel` 99Food's docs do not
   * list: that order reads as not paid, unless 99Food delivers it. The line carries the code alone.
   */
  logger?: Pick<MarketplaceLogger, "warn">;
}

/** Build the 99Food adapter. Its reasons are static: a dialog never waits on 99Food. */
export function createNinetyNineFoodAdapter(config: NinetyNineFoodAdapterConfig): MarketplaceAdapter {
  const dialect = ninetyNineFoodDialect();
  const reasons: readonly CancellationReason[] = NINETY_NINE_FOOD_REASON_CODES.map((code) => ({
    code,
    label: config.copy.reasonLabels[code],
    itemUnavailable: code === OPEN_DELIVERY_ITEM_UNAVAILABLE,
    // `outOfStockItems` is optional in the spec, and not sent (see `cancellation` below).
    needsItems: false,
  }));
  const orderOptions: NinetyNineFoodOrderOptions = {
    missingStreetNumber: config.copy.missingStreetNumber,
    onUnknownPayChannel: (payChannel) => config.logger?.warn(`99Food pay_channel ${payChannel} is not a known one: the order reads as not paid, unless 99Food delivers it`),
  };
  // `outOfStockItems` wants 99Food's item uuids; the engine keeps SKUs (`externalCode`). Not sent.
  const cancellation = { outOfStockAsSkus: false };
  return {
    provider: NINETY_NINE_FOOD_PROVIDER,
    capabilities: {
      apiConfirm: true,
      apiCancel: true,
      // The spec lets a merchant request a cancellation before or after the
      // confirm ("rules may vary depending on the timing"); the answer says.
      cancelAfterAccept: true,
      // 202, then a CANCELLED or CANCELLATION_REQUEST_DENIED event.
      asyncCancellationOutcome: true,
      perOrderAppLink: false,
      // `OrderConfirmed.preparationTime`, in minutes.
      confirmTakesPreparationTime: true,
      cancellationAnswerWindowMs: NINETY_NINE_FOOD_CANCELLATION_ANSWER_WINDOW_MS,
      // Open Delivery's readyForPickup, dispatch and delivered / pickedUp (`../open-delivery/orders.ts`).
      statusSteps: ["READY", "DISPATCHED", "HANDED_OVER"],
      // 99Food resends a delivery until it reads this.
      webhookAnswerStatus: 200,
      webhookAnswerBody: { errno: 0, errmsg: "ok" },
      // `orderConfirm`: the store accepted in 99Food's own app.
      marketplaceConfirms: true,
    },
    // Its ids are 64-bit integers.
    parseDelivery: parseJsonSafeIntegers,
    normalize: (payload) => normalizeNinetyNineFoodEvent(payload, orderOptions),
    readSignature: (header) => header(NINETY_NINE_FOOD_SIGNATURE_HEADER),
    verifySignature: verifyNinetyNineFoodSignature,
    cancellationReasons: () => reasons,
    fetchOrder: (ctx, order) => ninetyNineFoodFetchOrder(ctx, order, orderOptions),
    confirm: (ctx, order, input) => openDeliveryConfirm(ctx, dialect, order, input),
    requestCancellation: (ctx, order, input) =>
      openDeliveryRequestCancellation(ctx, dialect, order, input, cancellation),
    statusSupported: STATUS.supported,
    informStatus: (ctx, order, facts) => STATUS.inform(ctx, dialect, order, facts),
    appLink: () => NINETY_NINE_FOOD_PORTAL_URL,
    ...(config.pauseByStoreSwitch ? { availability: openDeliveryAvailability() } : {}),
  };
}

export {
  NINETY_NINE_FOOD_REASON_CODES,
  type NinetyNineFoodAdapterCopy,
  type NinetyNineFoodReasonCode,
} from "./copy";
export { ninetyNineFoodFetchOrder } from "./fetch-order";
export { normalizeNinetyNineFoodOrder, type NinetyNineFoodOrderOptions } from "./normalize";
export { normalizeNinetyNineFoodEvent, verifyNinetyNineFoodSignature } from "./webhook";
export {
  NINETY_NINE_FOOD_API_URL,
  ninetyNineFoodCall,
  ninetyNineFoodSign,
  ninetyNineFoodSignedCall,
  type NinetyNineFoodAnswer,
  type NinetyNineFoodFields,
  type NinetyNineFoodRequest,
} from "./client";
export { ninetyNineFoodStoreCall, ninetyNineFoodStoreToken, type NinetyNineFoodStoreAnswer } from "./token";
export { openDeliveryAvailability, openDeliverySetMerchantStatus } from "./pause";

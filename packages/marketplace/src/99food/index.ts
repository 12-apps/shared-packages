import type { CancellationReason, MarketplaceAdapter } from "../core/adapter";
import { parseJsonSafeIntegers } from "../core/json-safe-integers";
import type { MarketplaceLogger } from "../core/ports";
import { ninetyNineFoodAskForRequests, ninetyNineFoodDisputes } from "./cancel-requests";
import { NINETY_NINE_FOOD_ITEM_UNAVAILABLE, NINETY_NINE_FOOD_REASON_CODES, type NinetyNineFoodAdapterCopy } from "./copy";
import { ninetyNineFoodFetchOrder } from "./fetch-order";
import { NINETY_NINE_FOOD_PROVIDER } from "./normalize";
import {
  ninetyNineFoodCancel,
  ninetyNineFoodConfirm,
  ninetyNineFoodInformStatus,
  ninetyNineFoodReasonApplies,
  ninetyNineFoodStatusPrerequisite,
  ninetyNineFoodStatusSupported,
} from "./orders";
import { openDeliveryAvailability } from "./pause";
import {
  NINETY_NINE_FOOD_SIGNATURE_HEADER,
  normalizeNinetyNineFoodEvent,
  verifyNinetyNineFoodSignature,
  type NinetyNineFoodEventOptions,
} from "./webhook";

/**
 * `@12-apps/marketplace/99food` — 99Food, as one adapter on the engine.
 *
 * 99Food's API is its own Open Platform, not Open Delivery (FUT-6196). This
 * adapter is moving onto it: `./client.ts` and `./token.ts` are its call and
 * its per-store token (FUT-7704), `./webhook.ts` its deliveries (FUT-7706),
 * `./normalize.ts` and `./fetch-order.ts` its orders (FUT-7707),
 * `./orders.ts` what the store answers (FUT-7708), `./cancel-requests.ts`
 * the customers' requests to cancel (FUT-7710) and `./refund-requests.ts`
 * those for a refund (FUT-7711). The pause alone is still
 * Open Delivery v1.7.1 (`../open-delivery/`, shared with Keeta), and has never
 * been seen to work against 99Food; FUT-7709 replaces it.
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

/** Past this, a cancellation still not sent is not sent any more. ESTIMATED: 99Food's docs name no deadline. */
export const NINETY_NINE_FOOD_CANCELLATION_ANSWER_WINDOW_MS = 5 * 60_000;

/**
 * Where "open it on 99Food" goes: the merchant portal. The portal's root
 * answers the sign-up page. No per-order deep link is known.
 */
export const NINETY_NINE_FOOD_PORTAL_URL = "https://merchant.99app.com/pt-BR/manager";

export interface NinetyNineFoodAdapterConfig {
  /** The words the adapter needs: reason labels, the missing-number text and the refusals of a customer's request. Required. */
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
  const reasons: readonly CancellationReason[] = NINETY_NINE_FOOD_REASON_CODES.map((code) => ({
    code,
    label: config.copy.reasonLabels[code],
    itemUnavailable: code === NINETY_NINE_FOOD_ITEM_UNAVAILABLE,
    // The call takes no items.
    needsItems: false,
  }));
  const orderOptions: NinetyNineFoodEventOptions = {
    missingStreetNumber: config.copy.missingStreetNumber,
    refusalReasonLabels: config.copy.refusalReasonLabels,
    refusalWithoutReason: config.copy.refusalWithoutReason,
    refundReasonLabels: config.copy.refundReasonLabels,
    onUnknownPayChannel: (payChannel) => config.logger?.warn(`99Food pay_channel ${payChannel} is not a known one: the order reads as not paid, unless 99Food delivers it`),
  };
  return {
    provider: NINETY_NINE_FOOD_PROVIDER,
    capabilities: {
      apiConfirm: true,
      apiCancel: true,
      // No page forbids it at any moment; 99Food's answer says.
      cancelAfterAccept: true,
      // The answer is the outcome.
      asyncCancellationOutcome: false,
      perOrderAppLink: false,
      confirmTakesPreparationTime: false,
      cancellationAnswerWindowMs: NINETY_NINE_FOOD_CANCELLATION_ANSWER_WINDOW_MS,
      statusSteps: ["READY", "HANDED_OVER"],
      // "You cannot skip steps": none goes before 99Food took the confirm.
      statusAfterConfirm: true,
      // 99Food resends a delivery until it reads this.
      webhookAnswerStatus: 200,
      webhookAnswerBody: { errno: 0, errmsg: "ok" },
      // `orderConfirm`: the store accepted in 99Food's own app.
      marketplaceConfirms: true,
      // `orderCancelApply` and `orderRefundApply`: the customer asks to cancel, or for a refund.
      disputes: true,
    },
    // Its ids are 64-bit integers.
    parseDelivery: parseJsonSafeIntegers,
    normalize: (payload) => normalizeNinetyNineFoodEvent(payload, orderOptions),
    readSignature: (header) => header(NINETY_NINE_FOOD_SIGNATURE_HEADER),
    verifySignature: verifyNinetyNineFoodSignature,
    cancellationReasons: () => reasons,
    reasonApplies: ninetyNineFoodReasonApplies,
    fetchOrder: (ctx, order) => ninetyNineFoodFetchOrder(ctx, order, orderOptions),
    confirm: ninetyNineFoodConfirm,
    requestCancellation: ninetyNineFoodCancel,
    statusSupported: ninetyNineFoodStatusSupported,
    statusPrerequisite: ninetyNineFoodStatusPrerequisite,
    informStatus: ninetyNineFoodInformStatus,
    disputes: ninetyNineFoodDisputes,
    afterLink: ninetyNineFoodAskForRequests,
    appLink: () => NINETY_NINE_FOOD_PORTAL_URL,
    ...(config.pauseByStoreSwitch ? { availability: openDeliveryAvailability() } : {}),
  };
}

export {
  NINETY_NINE_FOOD_REASON_CODES,
  type NinetyNineFoodAdapterCopy,
  type NinetyNineFoodReasonCode,
  type NinetyNineFoodRefundReason,
  type NinetyNineFoodRefusalReason,
} from "./copy";
export { ninetyNineFoodFetchOrder } from "./fetch-order";
export { normalizeNinetyNineFoodOrder, type NinetyNineFoodOrderOptions } from "./normalize";
export { normalizeNinetyNineFoodEvent, verifyNinetyNineFoodSignature, type NinetyNineFoodEventOptions } from "./webhook";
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

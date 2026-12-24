import type { CancellationReason, MarketplaceAdapter } from "../core/adapter";
import type { MarketplaceMerchantAdapter } from "../core/merchant-port";
import type { MarketplaceOpeningHoursAdapter } from "../core/opening-hours-port";
import { IFOOD_REASON_CODES, type IfoodAdapterCopy, type IfoodReasonCode } from "./copy";
import { IFOOD_CATALOGUE } from "./catalogue";
import { IFOOD_CATALOGUE_READER } from "./catalogue-read";
import { IFOOD_COURIER } from "./courier";
import { IFOOD_DISPUTES } from "./disputes";
import { IFOOD_LOGISTICS } from "./logistics";
import { IFOOD_SHIPPING } from "./shipping-calls";
import { unstatedOffPlatformEnd } from "./shipping-events";
import { ifoodFetchOrder } from "./fetch-order";
import { IFOOD_APP_LINKING } from "./app-linking";
import { IFOOD_EVENTS_POLLING } from "./events-polling";
import { IFOOD_LINKING } from "./linking";
import { normalizeIfoodEvent, readIfoodPresence, verifyIfoodSignature } from "./normalize";
import {
  IFOOD_ACKNOWLEDGEMENT,
  IFOOD_PORTAL_URL,
  ifoodConfirm,
  ifoodInformStatus,
  ifoodOrderCancellationReasons,
  ifoodRequestCancellation,
  ifoodStatusPrerequisite,
  ifoodStatusSupported,
} from "./outbound";
import { IFOOD_AVAILABILITY } from "./pause";
import { IFOOD_MERCHANT } from "./merchant";
import { IFOOD_OPENING_HOURS } from "./opening-hours";

/**
 * `@12-apps/marketplace/ifood` — iFood, as one adapter on the engine.
 *
 * The owner's rule: adapters live inside the lib, one per subpath, and no
 * provider-specific branch exists anywhere outside an adapter and its
 * registration. Everything iFood is under this folder; the engine reaches it
 * only through the {@link MarketplaceAdapter} port.
 *
 * ```ts
 * import { createIfoodAdapter } from "@12-apps/marketplace/ifood";
 * import { IFOOD_ADAPTER_COPY_PT_BR } from "@12-apps/marketplace/ifood/pt-BR";
 *
 * createMarketplaceEngine({ …ports, adapters: [createIfoodAdapter({ copy: IFOOD_ADAPTER_COPY_PT_BR })] });
 * ```
 */

/** The provider id iFood is registered under. */
export const IFOOD_PROVIDER = "IFOOD";

/** The one reason that means "an item is unavailable". */
const ITEM_UNAVAILABLE: IfoodReasonCode = "503";

/** How long iFood may take to answer a cancellation request: 5 minutes, ESTIMATED (see the adapter's capabilities). */
export const IFOOD_CANCELLATION_ANSWER_WINDOW_MS = 5 * 60_000;

export interface IfoodAdapterConfig {
  /** The words the adapter needs: reason labels and the missing-number text. Required. */
  copy: IfoodAdapterCopy;
}

/**
 * Build the iFood adapter. Its static reasons are the fallback: each order's
 * own are read from iFood in a job after its ingest (FUT-5984).
 */
export function createIfoodAdapter(config: IfoodAdapterConfig): MarketplaceAdapter & MarketplaceMerchantAdapter & MarketplaceOpeningHoursAdapter {
  const reasons: readonly CancellationReason[] = IFOOD_REASON_CODES.map((code) => ({
    code,
    label: config.copy.reasonLabels[code],
    itemUnavailable: code === ITEM_UNAVAILABLE,
    needsItems: false,
  }));
  const normalizeOptions = { missingStreetNumber: config.copy.missingStreetNumber };
  return {
    provider: IFOOD_PROVIDER,
    capabilities: {
      apiConfirm: true,
      apiCancel: true,
      cancelAfterAccept: true,
      asyncCancellationOutcome: true,
      perOrderAppLink: false,
      confirmTakesPreparationTime: false,
      // How long iFood takes, at most, to answer a cancellation request: its
      // CANCELLED or CANCELLATION_REQUEST_FAILED event. ESTIMATED, not read off
      // iFood's documentation, which names no answer deadline: iFood answers a
      // request in seconds when it answers at all, so 5 minutes is generous.
      // A host overrides it with the engine's `cancellationWindowMs`.
      cancellationAnswerWindowMs: IFOOD_CANCELLATION_ANSWER_WINDOW_MS,
      // Told what iFood has an endpoint for (ESTIMATED, see `./outbound.ts`): ready for
      // pickup, and dispatched for a merchant bag. Never "handed over": iFood's own
      // CONCLUDED is that.
      statusSteps: ["READY", "DISPATCHED"],
      // "Retorne `202 Accepted` em até 5 segundos" (Events `webhook-overview`, FUT-5984).
      webhookAnswerStatus: 202,
      // CFM: the store accepted on iFood's own app (FUT-5653).
      marketplaceConfirms: true,
      // A step is told only once iFood took the confirm (FUT-5673).
      statusAfterConfirm: true,
      // The Negotiation Platform (FUT-6099): HSD / HSS events, answered through `disputes`.
      disputes: true,
    },
    normalize: (payload) => normalizeIfoodEvent(payload, normalizeOptions),
    readSignature: (header) => header("x-ifood-signature") ?? header("x-signature"),
    verifySignature: verifyIfoodSignature,
    cancellationReasons: () => reasons,
    // The Catalog API v2.0: each item is written and paused through the API (FUT-4768).
    catalogue: IFOOD_CATALOGUE,
    // The same API read back: the menu the store keeps on iFood, for the host to import (FUT-951).
    catalogueReader: IFOOD_CATALOGUE_READER,
    confirm: (ctx, order) => ifoodConfirm(ctx, order),
    requestCancellation: ifoodRequestCancellation,
    // iFood's events carry only the order id: a PLACED with no items is fetched (FUT-5800).
    fetchOrder: (ctx, order) => ifoodFetchOrder(ctx, order, normalizeOptions),
    statusSupported: ifoodStatusSupported,
    informStatus: ifoodInformStatus,
    statusPrerequisite: ifoodStatusPrerequisite,
    // The presence heartbeat, the events' acknowledgment and each order's own reasons (FUT-5984).
    presence: readIfoodPresence,
    acknowledgement: IFOOD_ACKNOWLEDGEMENT,
    // The same events read by polling every 30 s through the app, beside the webhook (FUT-7392).
    eventsPolling: IFOOD_EVENTS_POLLING,
    orderCancellationReasons: ifoodOrderCancellationReasons,
    // The Merchant API's interruptions: an id and an end per closure (FUT-4851).
    availability: IFOOD_AVAILABILITY,
    // The store's details, status and hand-set closures (FUT-7393); its week, replaced whole on each save (FUT-7394).
    merchant: IFOOD_MERCHANT,
    openingHours: IFOOD_OPENING_HOURS,
    // The CENTRALIZED app (FUT-5798): a store authorizes the software's app on the portal and picks
    // its store from the app's list; iFood's webhook serves centralized apps only. It wins at every
    // entry point. The distributed half (FUT-5613) stays declared: a store linked through it keeps
    // refreshing its own token until it links again.
    appLinking: IFOOD_APP_LINKING,
    linking: IFOOD_LINKING,
    // iFood's fleet: the pickup-code check and the courier's tracking (FUT-5665).
    courier: IFOOD_COURIER,
    // The buyer's disputes: accept, reject with iFood's reason, or one of its alternatives (FUT-6099).
    disputes: IFOOD_DISPUTES,
    logistics: IFOOD_LOGISTICS,
    // The Shipping module: iFood's courier for the store's own deliveries, on the store's connection (FUT-6430).
    shipping: IFOOD_SHIPPING,
    // The end of the store's own delivery, when its event names no sales channel (FUT-8992).
    unstatedOffPlatformEnd,
    // No per-order deep link is known, so the portal, where a live order is
    // on the first screen.
    appLink: () => IFOOD_PORTAL_URL,
  };
}

export { IFOOD_REASON_CODES, type IfoodAdapterCopy, type IfoodReasonCode } from "./copy";
export { normalizeIfoodEvent, readIfoodOrder, readIfoodPresence, verifyIfoodSignature } from "./normalize";
export { ifoodFetchOrder } from "./fetch-order";
export { IFOOD_CATALOGUE, ifoodItemBody, ifoodItemId, ifoodProductId } from "./catalogue";
export { IFOOD_CATALOGUE_READER } from "./catalogue-read";
export { IFOOD_LINKING } from "./linking";
export { IFOOD_EVENTS_POLLING } from "./events-polling";
export { IFOOD_APP_LINKING, IFOOD_APPS_PORTAL_URL, ifoodAddressLine } from "./app-linking";
export { IFOOD_COURIER, readIfoodCourierEvent } from "./courier";
export { IFOOD_IMAGE_BASE_URL } from "./catalogue-snapshot";
export { IFOOD_AVAILABILITY, ifoodLocalTime, ifoodPause, ifoodResume } from "./pause";
export {
  IFOOD_LOGISTICS,
  IFOOD_LOGISTICS_STEPS,
  IFOOD_LOGISTICS_VEHICLES,
  ifoodLogisticsAssignDriver,
  ifoodLogisticsStep,
  ifoodLogisticsStepsTo,
  ifoodLogisticsVerifyDeliveryCode,
  type IfoodDeliveryCodeResult,
  type IfoodLogisticsDriver,
  type IfoodLogisticsInvalid,
  type IfoodLogisticsStep,
  type IfoodLogisticsVehicle,
} from "./logistics";
// iFood Shipping, "Entrega Sob Demanda" (FUT-5667, FUT-5666): wire calls the host's jobs make.
export {
  IFOOD_SHIPPING_API,
  IFOOD_SHIPPING_ERROR_CODES,
  IFOOD_SHIPPING_TOKEN_REFRESH_AHEAD_MS,
  ifoodCancelRequestDriver,
  ifoodRequestDriver,
  ifoodShippingQuoteForAddress,
  ifoodShippingQuoteForOrder,
  ifoodShippingRetryDelayMs,
  ifoodShippingTracking,
  type IfoodShippingAlreadyCancelled,
  type IfoodShippingErrorCode,
  type IfoodShippingFailure,
  type IfoodShippingInvalid,
  type IfoodShippingPaymentMethod,
  type IfoodShippingQuote,
  type IfoodShippingQuoteRef,
  type IfoodShippingQuoteResult,
  type IfoodShippingRequested,
  type IfoodShippingTrackingResult,
} from "./shipping";
export {
  IFOOD_SHIPPING_CALL_KEY_MAX,
  ifoodShippingCancel,
  ifoodShippingCancellationReasons,
  ifoodShippingCreateOrder,
  type IfoodShippingCreateOptions,
  type IfoodShippingCreateResult,
  type IfoodShippingItem,
  type IfoodShippingOrderInput,
  type IfoodShippingReasonsResult,
} from "./shipping-orders";
export {
  IFOOD_SHIPPING_ADDRESS_CHANGE_MAX_METERS,
  ifoodShippingAcceptAddressChange,
  ifoodShippingConfirmAddress,
  ifoodShippingDenyAddressChange,
  ifoodShippingRequestAddressChange,
  ifoodShippingSafeDelivery,
  type IfoodAddressChangeResult,
  type IfoodSafeDeliveryResult,
  type IfoodSafeDeliveryScore,
  type IfoodShippingAddress,
} from "./shipping-address";
export {
  IFOOD_SHIPPING_EVENT_TYPES,
  readIfoodShippingEvent,
  type IfoodShippingEvent,
  type IfoodShippingEventAddress,
  type IfoodShippingEventType,
} from "./shipping-events";
export {
  IFOOD_SHIPPING_CALL_KEY_FIELD,
  ifoodShippingOrderDetails,
  type IfoodShippingOrderDetails,
  type IfoodShippingOrderDetailsItem,
  type IfoodShippingOrderDetailsResult,
} from "./shipping-order-read";
export { IFOOD_SHIPPING, type IfoodShippingCalls } from "./shipping-calls";

import type { AdapterCallContext } from "../core/adapter";
import type { PickupCodeCallResult } from "../core/courier-port";
import type { MarketplaceShippingModule } from "../core/shipping";
import { IFOOD_COURIER } from "./courier";
import {
  ifoodCancelRequestDriver,
  ifoodRequestDriver,
  ifoodShippingQuoteForAddress,
  ifoodShippingQuoteForOrder,
  ifoodShippingTracking,
  type IfoodShippingQuoteRef,
  type IfoodShippingQuoteResult,
  type IfoodShippingTrackingResult,
} from "./shipping";
import {
  ifoodShippingAcceptAddressChange,
  ifoodShippingConfirmAddress,
  ifoodShippingDenyAddressChange,
  ifoodShippingRequestAddressChange,
  ifoodShippingSafeDelivery,
  type IfoodAddressChangeResult,
  type IfoodSafeDeliveryResult,
  type IfoodShippingAddress,
} from "./shipping-address";
import {
  ifoodShippingCancel,
  ifoodShippingCancellationReasons,
  ifoodShippingCreateOrder,
  type IfoodShippingCreateOptions,
  type IfoodShippingCreateResult,
  type IfoodShippingOrderInput,
  type IfoodShippingReasonsResult,
} from "./shipping-orders";
import { unstatedOffPlatformEnd } from "./shipping-events";
import { ifoodShippingOrderDetails, type IfoodShippingOrderDetailsResult } from "./shipping-order-read";
import type { IfoodShippingFailure, IfoodShippingRequested } from "./shipping-wire";

/**
 * iFood's Shipping calls bound to one store's connection (FUT-6430): what
 * `engine.shipping(clientId, "IFOOD", IFOOD_SHIPPING)` answers. Each method is
 * the `ifoodShipping*` function of the same name with the call context (and,
 * where iFood's path names it, the store's merchant id) filled in; each reads
 * the clock at its own call. Every answer, refusals included, is the
 * function's own; none throws.
 */
export interface IfoodShippingCalls {
  /** The store's iFood merchant id, as the connection names it. */
  readonly merchantId: string;
  /** The quote for a door, for an order placed off the platform (`/merchants/{merchantId}/deliveryAvailabilities`). */
  quoteForAddress(point: { latitude: number; longitude: number }): Promise<IfoodShippingQuoteResult>;
  /** The quote for an order placed on the platform (FUT-5666). */
  quoteForOrder(externalOrderId: string): Promise<IfoodShippingQuoteResult>;
  /** Ask a courier for an order placed on the platform, with a live quote. */
  requestDriver(input: { externalOrderId: string; quote: IfoodShippingQuoteRef; idempotencyKey: string }): Promise<IfoodShippingRequested | IfoodShippingFailure>;
  /** Withdraw that request before a courier accepts. */
  cancelRequestDriver(input: { externalOrderId: string; idempotencyKey: string }): Promise<IfoodShippingRequested | IfoodShippingFailure>;
  /** Where the courier is, for either kind of order. */
  tracking(orderId: string): Promise<IfoodShippingTrackingResult>;
  /**
   * Register an order placed off the platform (`/merchants/{merchantId}/orders`), tagged with the
   * input's `callKey`. A create whose answer was lost is never sent again: iFood makes a new order per
   * send. `replay` is deprecated (see {@link IfoodShippingCreateOptions.replay}).
   */
  createOrder(input: IfoodShippingOrderInput, idempotencyKey: string, options?: IfoodShippingCreateOptions): Promise<IfoodShippingCreateResult>;
  /**
   * Cancel an off-platform delivery, with one of the reasons `cancellationReasons` read: one the create
   * answered, or a duplicate `orderDetails` found carrying the call key of an order already held.
   */
  cancel(orderId: string, input: { code: string; reason: string }, idempotencyKey: string): Promise<IfoodShippingRequested | IfoodShippingFailure>;
  cancellationReasons(orderId: string): Promise<IfoodShippingReasonsResult>;
  /**
   * Read an order iFood's Shipping made (`GET /order/v1.0/orders/{id}`): its `additionalInfo.metadata`,
   * the call key in it, its items and its sales channel, to match it to the create that made it.
   */
  orderDetails(orderId: string): Promise<IfoodShippingOrderDetailsResult>;
  /**
   * Check the code a courier says at the counter (`POST /order/v1.0/orders/{id}/validatePickupCode`,
   * FUT-7398), for either kind of order. Before a courier is assigned iFood answers 412 with an empty
   * body: a `refused` with that status, never a verdict.
   */
  validatePickupCode(orderId: string, code: string): Promise<PickupCodeCallResult>;
  /** The customer confirmed the original address. */
  confirmAddress(orderId: string, idempotencyKey: string): Promise<IfoodAddressChangeResult>;
  requestAddressChange(
    orderId: string,
    address: IfoodShippingAddress,
    idempotencyKey: string,
    original?: { latitude: number; longitude: number },
  ): Promise<IfoodAddressChangeResult>;
  acceptAddressChange(orderId: string, idempotencyKey: string): Promise<IfoodAddressChangeResult>;
  denyAddressChange(orderId: string, idempotencyKey: string): Promise<IfoodAddressChangeResult>;
  safeDelivery(orderId: string): Promise<IfoodSafeDeliveryResult>;
}

/** The courier port's check, for an order Shipping knows only by its id. */
function validatePickupCode(ctx: AdapterCallContext, orderId: string, code: string): Promise<PickupCodeCallResult> {
  const order = { externalOrderId: orderId, externalDisplayId: null, hostOrderCode: orderId, placedAt: ctx.now };
  return IFOOD_COURIER.validatePickupCode(ctx, order, { code });
}

/** iFood's Shipping module: the adapter's `shipping`, and what a host passes to `engine.shipping`. */
export const IFOOD_SHIPPING: MarketplaceShippingModule<IfoodShippingCalls> = {
  // The end of the store's own delivery, when its event names no sales channel (FUT-8992).
  unstatedOffPlatformEnd,
  bind: (connection) => {
    const ctx = () => connection.context();
    const merchantId = connection.merchantId;
    return {
      merchantId,
      quoteForAddress: (point) => ifoodShippingQuoteForAddress(ctx(), merchantId, point),
      quoteForOrder: (externalOrderId) => ifoodShippingQuoteForOrder(ctx(), externalOrderId),
      requestDriver: (input) => ifoodRequestDriver(ctx(), input),
      cancelRequestDriver: (input) => ifoodCancelRequestDriver(ctx(), input),
      tracking: (orderId) => ifoodShippingTracking(ctx(), orderId),
      createOrder: (input, idempotencyKey, options) => ifoodShippingCreateOrder(ctx(), merchantId, input, idempotencyKey, options),
      cancel: (orderId, input, idempotencyKey) => ifoodShippingCancel(ctx(), orderId, input, idempotencyKey),
      cancellationReasons: (orderId) => ifoodShippingCancellationReasons(ctx(), orderId),
      orderDetails: (orderId) => ifoodShippingOrderDetails(ctx(), orderId),
      validatePickupCode: (orderId, code) => validatePickupCode(ctx(), orderId, code),
      confirmAddress: (orderId, idempotencyKey) => ifoodShippingConfirmAddress(ctx(), orderId, idempotencyKey),
      requestAddressChange: (orderId, address, idempotencyKey, original) =>
        ifoodShippingRequestAddressChange(ctx(), orderId, address, idempotencyKey, original),
      acceptAddressChange: (orderId, idempotencyKey) => ifoodShippingAcceptAddressChange(ctx(), orderId, idempotencyKey),
      denyAddressChange: (orderId, idempotencyKey) => ifoodShippingDenyAddressChange(ctx(), orderId, idempotencyKey),
      safeDelivery: (orderId) => ifoodShippingSafeDelivery(ctx(), orderId),
    };
  },
};

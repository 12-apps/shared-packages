import type { MarketplaceShippingModule } from "../core/shipping";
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
  /** Register an order placed off the platform (`/merchants/{merchantId}/orders`); `replay` re-sends one whose answer was lost. */
  createOrder(input: IfoodShippingOrderInput, idempotencyKey: string, options?: IfoodShippingCreateOptions): Promise<IfoodShippingCreateResult>;
  /** Cancel an off-platform delivery, with one of the reasons `cancellationReasons` read. */
  cancel(orderId: string, input: { code: string; reason: string }, idempotencyKey: string): Promise<IfoodShippingRequested | IfoodShippingFailure>;
  cancellationReasons(orderId: string): Promise<IfoodShippingReasonsResult>;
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

/** iFood's Shipping module: the adapter's `shipping`, and what a host passes to `engine.shipping`. */
export const IFOOD_SHIPPING: MarketplaceShippingModule<IfoodShippingCalls> = {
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
      confirmAddress: (orderId, idempotencyKey) => ifoodShippingConfirmAddress(ctx(), orderId, idempotencyKey),
      requestAddressChange: (orderId, address, idempotencyKey, original) =>
        ifoodShippingRequestAddressChange(ctx(), orderId, address, idempotencyKey, original),
      acceptAddressChange: (orderId, idempotencyKey) => ifoodShippingAcceptAddressChange(ctx(), orderId, idempotencyKey),
      denyAddressChange: (orderId, idempotencyKey) => ifoodShippingDenyAddressChange(ctx(), orderId, idempotencyKey),
      safeDelivery: (orderId) => ifoodShippingSafeDelivery(ctx(), orderId),
    };
  },
};

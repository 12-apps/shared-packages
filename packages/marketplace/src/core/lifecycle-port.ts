import type { MarketplaceDeliveredBy, NormalizedMarketplaceOrder } from "./types";

/** What the engine tells the host about the order a lifecycle event names. */
export interface MarketplaceLifecycleFacts {
  /** Who carries the delivery: the merchant's courier, the marketplace's fleet; null for a take-out or when unstated. */
  deliveredBy: MarketplaceDeliveredBy | null;
}

/**
 * The host's answer to a lifecycle event: `moved` (the order moved forward),
 * `unchanged` (it did not, with the engine's default reason), or `unchanged`
 * with the host's own reason, which becomes the inbox row's (an inbox row is
 * a human's; "no courier named for a merchant delivery" is more use than
 * "already at or past DISPATCHED").
 */
export type MarketplaceLifecycleAnswer = "moved" | "unchanged" | { kind: "unchanged"; reason: string };

/** What the host hears about an order it already has whose content the marketplace changed. */
export interface OrderChangedPort {
  /**
   * OPTIONAL (FUT-7710). The marketplace took a part of the order out. `order`
   * is the WHOLE order as it is now, never a difference: what was cancelled is
   * out of its lines, and `refundedCents` is what the buyer got back.
   *
   * It may be called twice with the same order, and calls may arrive OUT OF
   * ORDER: an older reading can come after a newer one. A host ignores a call
   * whose `refundedCents` is lower than the one it holds, and where it is equal,
   * or none is stated, compares the lines' quantities: a part cancelled never
   * comes back.
   *
   * A throw is retried, with the order read again. It never means a cancelled
   * order (`onRefused` does), and an order that already ended here is not told.
   * Absent: the change is recorded and nothing is read.
   */
  onOrderChanged?(clientId: string, orderId: string, order: NormalizedMarketplaceOrder): Promise<void>;
}

import type { MerchantRef } from "@12-apps/payments-backend";

/**
 * The money of a subscription refund is back, and the series' own row could not say so (FUT-8466). Declared here,
 * equal to the payments package's own `RefundStoreFailure`: a payments release inside this package's peer range may
 * not have that type, and billing must still compile against it.
 */
export interface SubscriptionRefundStoreFailure {
  merchant: MerchantRef;
  provider: string;
  providerChargeId: string;
  /** The subscription payment's id. */
  reference: string;
  subject: string;
  /** What the store threw. */
  error: unknown;
}

export interface SubscriptionRefundStorePort {
  /**
   * Hears the store's error once, for the host's error tracker. The refund stands, and the sweep closes the row
   * later. A payments release that does not have this port never calls it.
   */
  onStoreFailure?: (failure: SubscriptionRefundStoreFailure) => void | Promise<void>;
}

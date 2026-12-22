/**
 * What an order screen reads of a marketplace order: the facts as the host's
 * order read serves them, and the view the screen draws. The host's own
 * detail type extends {@link OrderMarketplaceWire} and
 * {@link OrderMarketplaceFacts}; a wider one fits.
 */

/** The marketplace's own reason for a cancellation, for the cancel dialog's list. */
export interface MarketplaceReasonOption {
  code: string;
  label: string;
  itemUnavailable: boolean;
}

/**
 * The facts of the order itself that become rows under the notice (FUT-7728's
 * fields of `NormalizedMarketplaceOrder`, and the pickup code). Each is
 * optional: absent, null or blank draws no row, so a server that sends none
 * keeps the screen as it was.
 */
export interface MarketplaceOrderRowsWire {
  /** The buyer's note on the whole order. */
  note?: string | null;
  /** Whether the buyer asked for cutlery. Null is "did not say", never a no. */
  needCutlery?: boolean | null;
  /** This delivery's code on the marketplace's hand-over page. Never a phone extension. */
  locator?: string | null;
  /** The code the marketplace's own courier collects the order by. Drawn only when `display` is true. */
  handoverCode?: { code: string; display: boolean } | null;
  /**
   * The code of the order's pickup. Send it only where the store may READ it:
   * a code the store checks at the counter, by typing what the courier says,
   * stays on the server.
   */
  pickupCode?: string | null;
}

/** A marketplace order's facts, as the host's order read serves them; `null` on any other order. */
export interface MarketplaceFactsWire extends MarketplaceOrderRowsWire {
  provider: string;
  /** The name a person reads; every sentence takes it from here. */
  name: string;
  status: string;
  /** Where the store's own cancellation request stands. */
  cancellation: 'PENDING' | 'REQUESTED' | 'CONFIRMED' | 'FAILED' | null;
  cancellationReasonCode: string | null;
  /** Why the store's request FAILED (request first): REFUSED, UNREACHABLE (ours never got a judgement) or TIMEOUT. */
  cancellationFailure?: 'REFUSED' | 'UNREACHABLE' | 'TIMEOUT' | null;
  /** The marketplace never took the store's acceptance. */
  confirmFailed: boolean;
  /** The marketplace's own number for the order ("7020"), what the person searches there. */
  code?: string | null;
  /** Where "open on the marketplace" goes. */
  appUrl: string | null;
  reasons: readonly MarketplaceReasonOption[];
  suggestedReason: string | null;
}

/** The wire's half of the host's order detail. */
export interface OrderMarketplaceWire {
  marketplace?: MarketplaceFactsWire | null;
  /** How the marketplace says it was paid (`NormalizedPayments`); absent on an older server. */
  marketplacePayment?: unknown;
  /** The code that reaches the buyer through the marketplace's masked number. */
  buyerPhoneLocalizer?: string | null;
  /** The order's payment method on the host; the paid line is read only for `MARKETPLACE`. */
  method?: string;
}

/** The view's half of the host's order detail. */
export interface OrderMarketplaceFacts {
  marketplace: MarketplaceFactsWire | null;
  /** The payment line's method when the marketplace took the money: where, how, and the card's brand. */
  marketplacePaidLabel: string | null;
  buyerPhoneLocalizer: string | null;
}

/** A list row's cancellation, as the host's list read serves it. */
export interface MarketplaceRowCancel {
  state: 'WAITING' | 'FAILED';
  name: string;
}

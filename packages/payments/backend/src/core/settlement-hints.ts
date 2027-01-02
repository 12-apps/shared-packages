/**
 * Extra correlation a provider needs to CONFIRM a settlement, beyond the
 * host's own reference.
 *
 * Some providers do not accept "did reference X get paid?" as a question.
 * InfinitePay's `payment_check` takes `handle`, `order_nsu`, `transaction_nsu`
 * and `slug` together: the reference alone answers "not paid" indefinitely,
 * which is precisely what a genuinely paid R$ 1,01 got, right up to the
 * timeout that then blamed the payer.
 *
 * Both fields become knowable at different moments — `slug` when the charge is
 * created, `transactionNsu` only once the buyer has actually paid (it arrives
 * on the return redirect and on the webhook) — so this is a bag of what the
 * caller happens to hold, never a contract that either is present. An adapter
 * that needs neither ignores it.
 *
 * Its own module purely so `core/types.ts` stays inside the size gate.
 */
export interface SettlementHints {
  /** Provider-side invoice/checkout code, learned when the charge was created. */
  slug?: string;
  /** Provider-side transaction id, learned only once the payment happened. */
  transactionNsu?: string;
  /**
   * Provider-side ORDER (container) id the charge lives under, when the
   * provider keys its read API by order rather than by charge (FUT-681).
   *
   * PagBank is the case: an unpaid PIX order carries NO charge at all — the
   * charge is minted only when the buyer pays — so at creation the order id is
   * the only identity in existence, and `GET /orders/{id}` stays the one poll
   * that answers for both paid and unpaid states. Carrying it here (instead of
   * smuggling it through `providerChargeId`) is what lets `providerChargeId`
   * become the real charge id the moment one exists, and what lets the charge
   * store re-key a row recorded under the order id when the paid webhook
   * finally names the charge.
   */
  orderId?: string;
}

/**
 * What a lookup by reference is told: the hints, and WHEN the charge was tried
 * (FUT-9790). A type of its own because {@link SettlementHints} is saved with a
 * charge, and the time of an attempt is no part of one.
 *
 * The two come together, or not at all when nobody knows the time. An adapter
 * that reads a provider's records by date needs them and throws without them;
 * one that asks for the reference itself ignores them, and `alsoAround` too.
 */
export interface ChargeLookup extends SettlementHints {
  /** When the first attempt the lookup must cover was made. */
  attemptedFrom?: Date;
  /** When the last one was made: the same moment for a single attempt. */
  attemptedUntil?: Date;
  /**
   * One more moment the charge may have been made at, away from those two. One
   * found around it is the answer, also when the time above could not be read.
   * `required` says what not reading it means: true, and null needs both times
   * read whole; false, and it can only ADD a charge, the time above alone
   * saying null or throwing.
   */
  alsoAround?: { at: Date; required: boolean };
  /**
   * The moment the caller took as now. An adapter that reckons how much of a
   * time is already past counts from here, not from its own clock, which has
   * moved on while the credentials were read.
   */
  askedAt?: Date;
  /**
   * That around NOW is part of the proof, said outright: dates that happen to
   * match do not say it.
   *
   * `ONLY`: the time above IS now. Every attempt known of was answered, and
   * the proof is for a charge made again since.
   *
   * `ALSO`: null needs around now read, and the time above too. For a stop
   * still open, and for an attempt whose create may have hung: its charge is
   * then stamped long after the create began. A `required` `alsoAround` is
   * this same now.
   *
   * Left out, the time above is read to 15 minutes after it, and no charge
   * there is null.
   */
  aroundNow?: 'ONLY' | 'ALSO';
}

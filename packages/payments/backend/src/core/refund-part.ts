/**
 * The shapes a PART refund is counted with (FUT-8477). No imports, so
 * `core/types` and the webhook event can both name them; the rules are in
 * `refund-parts.ts`.
 */

/** One refund of part of a charge, as this package keeps it on the stored row. */
export interface RefundPart {
  /** The provider's own id for this refund, or null when it named none. */
  id: string | null;
  cents: number;
  /** `PENDING`: asked for, not back yet, and in no total. */
  state: 'PENDING' | 'RETURNED';
  /** The host knows of it: it asked for it, or its reaction to the notice finished. */
  told: boolean;
  /** It can be read as a new refund or as one already counted. */
  uncertain?: true;
}

/** What a stored charge gains. JSON inside the snapshot: no migration. */
export interface ChargeRefundParts {
  /** Set by this package only; no provider reports it. */
  refundParts?: readonly RefundPart[];
}

/** What an adapter says about how much of the charge a refund covers. */
export interface RefundCoverage {
  /**
   * `PART`: this refund alone, which may or may not complete the charge.
   * `WHOLE`: the provider says the whole charge went back. Absent: the adapter
   * does not say, and the refund is read as it always was.
   */
  coverage?: 'PART' | 'WHOLE';
  /** What the charge had captured, when the payload says. */
  capturedCents?: number;
  /** The provider's EXACT total returned on the charge, this refund included. */
  returnedSoFarCents?: number;
  /**
   * A figure that is either the total so far or this refund alone (Pagar.me's
   * `canceled_amount`, which no document settles): the total is never below it.
   */
  returnedAtLeastCents?: number;
}

/** Where the charge stands once a refund is recorded on it. */
export interface RefundStanding {
  capturedCents: number;
  /** Everything known to have gone back, this refund included. */
  totalCents: number;
  /** Nothing of the payment stands any more. */
  whole: boolean;
  /** The host already knew of this refund before this call. */
  told: boolean;
  /** The figures have two readings; `totalCents` is the lower one. */
  uncertain: boolean;
}

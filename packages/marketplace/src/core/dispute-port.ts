import type { AdapterCallContext } from "./adapter";

/**
 * A marketplace's disputes (FUT-6099): the buyer asks the marketplace for a
 * refund or a change AFTER the order was placed (iFood's Negotiation Platform,
 * "Plataforma de Negociação"), and the store answers: accept, reject with one
 * of the marketplace's reasons, or offer one of the alternatives the
 * marketplace sent. Provider-neutral: what a dispute carries is read by the
 * adapter, kept by the engine, drawn and worded by the host.
 */

/** The kinds of alternative a store may offer instead of what the buyer asked. */
export type DisputeAlternativeType = "REFUND" | "BENEFIT" | "ADDITIONAL_TIME";

/** One alternative the marketplace allows for THIS dispute. */
export interface DisputeAlternative {
  /** The marketplace's id for it; sent back with the proposal. */
  id: string;
  type: DisputeAlternativeType;
  /** A refund or a benefit: the most the store may offer, in cents; null when the marketplace states none. */
  maxAmountCents: number | null;
  /** More time: the minutes the marketplace allows, when it lists them; empty when it states none. */
  allowedMinutes: number[];
}

/** One reason the marketplace accepts with an answer: its code and its own words. */
export interface DisputeReason {
  code: string;
  description: string;
  /**
   * OPTIONAL. The marketplace's own text, when a refusal must repeat it and
   * `description` is worded for the store. Kept and handed back to the
   * adapter with the refusal; a host never sees it.
   */
  text?: string;
}

/** One line the buyer disputes, as the marketplace lists it. */
export interface DisputeItem {
  name: string;
  quantity: number;
  /** What the line cost, in cents; null when unstated. */
  amountCents: number | null;
}

/** A dispute the marketplace opened, normalized. */
export interface NormalizedDisputeOpened {
  /** The marketplace's id for the dispute: the key of every answer. */
  disputeId: string;
  /** What the buyer asks, the marketplace's own code (iFood: CANCELLATION, PARTIAL_CANCELLATION, …). */
  action: string;
  /** When in the order's life it was opened (iFood: AFTER_DELIVERY, PREPARATION_TIME, DELAY, …); null unstated. */
  handshakeType: string | null;
  /** Why, in the marketplace's words ("Faltou item"); null unstated. */
  reason: string | null;
  /** The buyer's own words; null unstated. */
  message: string | null;
  /** The buyer's photos: https URLs only. */
  evidenceUrls: string[];
  items: DisputeItem[];
  /** What the buyer asks back, in cents; null unstated. */
  requestedAmountCents: number | null;
  /** The store's deadline; null unstated. */
  expiresAt: Date | null;
  /**
   * OPTIONAL. How long the store has, for a marketplace that states a length
   * and no instant: the engine dates `expiresAt` from the moment the dispute
   * first arrived. Stated per dispute: two kinds of request may have two.
   */
  answerWindowMs?: number;
  /** When the buyer opened it; null unstated (the engine then keeps its clock). */
  openedAt: Date | null;
  /** What the marketplace does when the store does not answer (iFood: ACCEPT_CANCELLATION, …); null unstated. */
  timeoutAction: string | null;
  alternatives: DisputeAlternative[];
  /** The reasons a rejection may carry, as the marketplace sent them for this dispute. */
  rejectReasons: DisputeReason[];
  /** The reasons an acceptance may carry; sent only when the marketplace lists some. */
  acceptReasons: DisputeReason[];
}

/** How the marketplace closed a dispute. `OTHER`: closed, with a word the engine does not know. */
export type DisputeOutcome = "ACCEPTED" | "REJECTED" | "EXPIRED" | "ALTERNATIVE_REPLIED" | "OTHER";

/** A dispute the marketplace closed, normalized. */
export interface NormalizedDisputeSettled {
  disputeId: string;
  outcome: DisputeOutcome;
  /** When it closed; null unstated. */
  at: Date | null;
  /** What was refunded or granted, in cents; null unstated. */
  amountCents: number | null;
}

/** What a delivery says about a dispute, when it says one. */
export type NormalizedDisputeEvent =
  | { kind: "opened"; dispute: NormalizedDisputeOpened }
  | { kind: "settled"; settlement: NormalizedDisputeSettled };

/** The store's answer, as it is sent. */
export type DisputeAnswer =
  | { kind: "ACCEPT"; reasonCode: string | null }
  /** `reasonText`: the reason's `text`, when it was kept with one. */
  | { kind: "REJECT"; reasonCode: string; reasonText?: string }
  | { kind: "ALTERNATIVE"; alternative: DisputeAlternative; amountCents: number | null; minutes: number | null };

/** Why an answer did not land. */
export type DisputeFailureCode =
  | "ALREADY_ANSWERED"
  | "NOT_FOUND"
  | "INVALID_REASON"
  | "INVALID_AMOUNT"
  | "REFUSED"
  | "UNREACHABLE"
  | "NOT_CONNECTED"
  | "UNSUPPORTED";

/** One answer call's result: the outbound shapes, a refusal carrying the engine's code. */
export type DisputeAnswerResult =
  | { kind: "accepted" }
  | { kind: "refused"; status: number; message: string; code: DisputeFailureCode }
  | { kind: "retry"; reason: string; retryAfterMs?: number };

/** The adapter's disputes API. Present only on a marketplace with disputes (`capabilities.disputes`). */
export interface MarketplaceDisputeApi {
  /**
   * OPTIONAL. `false`: the marketplace never says how a dispute ended, so the
   * engine ends it itself, SETTLED on the answer the marketplace accepted or
   * EXPIRED at the dispute's `expiresAt`, and sends no answer from then on.
   * Absent, a dispute waits for the marketplace's own `settled` event.
   */
  announcesSettlement?: false;
  /** Send the store's answer to one dispute. Called only from the `marketplace.dispute-answer` job. */
  answer(
    ctx: AdapterCallContext,
    target: { externalOrderId: string; disputeId: string },
    answer: DisputeAnswer,
  ): Promise<DisputeAnswerResult>;
}

/** What the host hears after a dispute's commit (`order.onDispute`). */
export interface MarketplaceDisputeChange {
  kind: "opened" | "settled";
  disputeId: string;
}

/** The dispute table's delegate. OPTIONAL in `MarketplaceDb`: a host that has not composed it gets no disputes. */
export interface MarketplaceDisputeDelegate {
  findFirst(args: unknown): Promise<unknown>;
  findMany(args: unknown): Promise<unknown[]>;
  create(args: unknown): Promise<unknown>;
  updateMany(args: unknown): Promise<{ count: number }>;
}

import { runDisputeAnswer, type DisputeAnswerJobPayload, type DisputeAnswerOutcome } from "./dispute-job";
import { readDisputes, type MarketplaceDisputeView } from "./dispute-store";
import { answerDispute, type AnswerDisputeResult, type DisputeAnswerInput } from "./disputes";
import type { EngineContext } from "./ports";

/**
 * The engine's dispute calls (FUT-6099), bound to its context. ADOPTING §14
 * is the host's contract.
 */
export interface MarketplaceDisputeEngine {
  /**
   * The disputes to draw, oldest first: of these orders; or, with
   * `settledSince`, every one still open, being answered or waiting on the
   * marketplace, plus those settled since then. One statement.
   */
  disputes(input: { clientId: string; orderIds?: readonly string[]; settledSince?: Date }): Promise<MarketplaceDisputeView[]>;
  /**
   * The store's answer: judged, claimed and queued; refused locally with a code. No call to the marketplace.
   * With `orderId`, a dispute of another order is NOT_FOUND, before anything is claimed.
   */
  answerDispute(input: { clientId: string; disputeId: string; orderId?: string; answer: DisputeAnswerInput; now?: Date }): Promise<AnswerDisputeResult>;
  /** Send one claimed answer (the `marketplace.dispute-answer` job's body). */
  runDisputeAnswer(payload: DisputeAnswerJobPayload, attempt: { attempt: number; maxAttempts: number }): Promise<DisputeAnswerOutcome>;
}

export function disputeEngine(ctx: EngineContext): MarketplaceDisputeEngine {
  return {
    disputes: (input) => readDisputes(ctx, input),
    answerDispute: (input) => answerDispute(ctx, input),
    runDisputeAnswer: (payload, attempt) => runDisputeAnswer(ctx, payload, attempt),
  };
}

import type { CancellationReason, PresenceProbe } from "./adapter";
import { runAcknowledge, sweepAcknowledgements, type AcknowledgeJobPayload, type AcknowledgeOutcome } from "./acknowledge";
import { appCredentialsOf } from "./link-store";
import {
  readOrderReasons,
  runCancellationReasons,
  type CancellationReasonsJobPayload,
  type CancellationReasonsOutcome,
} from "./order-reasons";
import type { EngineContext } from "./ports";

/** A job run's attempt, as the runner says. */
interface Attempt {
  attempt: number;
  maxAttempts: number;
}

/**
 * The engine calls of the iFood homologation conformity (FUT-5984): the
 * webhook's answer status and presence heartbeat, the events'
 * acknowledgment, and each order's own cancellation reasons. Provider-neutral:
 * every answer is the adapter's.
 */
export interface MarketplaceConformityEngine {
  /** The status a recorded delivery is answered with: the adapter's, else 200. */
  answerStatus(provider: string): number;
  /** The body a 2xx answer to a delivery carries: the adapter's (FUT-7702), else null for the engine's own. */
  answerBody(provider: string): Readonly<Record<string, string | number | boolean | null>> | null;
  /** A delivery's raw body, read the adapter's way (FUT-7702), else `JSON.parse`. Throws when it is not readable. */
  parseDelivery(provider: string, rawBody: string): unknown;
  /** The delivery is the marketplace's presence heartbeat, not an event, or null. */
  presence(provider: string, payload: unknown): PresenceProbe | null;
  /**
   * Is this delivery signed by the software's own app on this marketplace, in
   * either environment (`appCredentials`)? No statement: what proves a
   * heartbeat that names no store.
   */
  signedByApp(provider: string, rawBody: string, signature: string | null): Promise<boolean>;
  /** One order's reasons for the refusal dialog: its own, read from the marketplace, else the static list. */
  orderReasons(clientId: string, orderId: string): Promise<readonly CancellationReason[]>;
  /** Run one acknowledgment (the `marketplace.acknowledge` job's body). */
  runAcknowledge(payload: AcknowledgeJobPayload, attempt: Attempt): Promise<AcknowledgeOutcome>;
  /** Re-queue the stores still owing an acknowledgment (run by the reconcile pass). */
  sweepAcknowledgements(): Promise<{ requeued: number }>;
  /** Read one order's reasons (the `marketplace.cancellation-reasons` job's body). */
  runCancellationReasons(payload: CancellationReasonsJobPayload, attempt: Attempt): Promise<CancellationReasonsOutcome>;
}

export function conformityEngine(ctx: EngineContext): MarketplaceConformityEngine {
  return {
    answerStatus: (provider) => ctx.registry.get(provider)?.capabilities.webhookAnswerStatus ?? 200,
    answerBody: (provider) => ctx.registry.get(provider)?.capabilities.webhookAnswerBody ?? null,
    parseDelivery: (provider, rawBody) => {
      const adapter = ctx.registry.get(provider);
      return adapter?.parseDelivery ? adapter.parseDelivery(rawBody) : (JSON.parse(rawBody) as unknown);
    },
    presence: (provider, payload) => ctx.registry.get(provider)?.presence?.(payload) ?? null,
    signedByApp: async (provider, rawBody, signature) => {
      const adapter = ctx.registry.has(provider) ? ctx.registry.get(provider) : null;
      if (!adapter || signature === null) return false;
      for (const environment of ["PRODUCTION", "SANDBOX"] as const) {
        const app = await appCredentialsOf(ctx, provider, environment);
        if (app && adapter.verifySignature(rawBody, signature, app.webhookSecret || app.clientSecret)) return true;
      }
      return false;
    },
    orderReasons: (clientId, orderId) => readOrderReasons(ctx, clientId, orderId),
    runAcknowledge: (payload, attempt) => runAcknowledge(ctx, payload, attempt),
    sweepAcknowledgements: () => sweepAcknowledgements(ctx),
    runCancellationReasons: (payload, attempt) => runCancellationReasons(ctx, payload, attempt),
  };
}

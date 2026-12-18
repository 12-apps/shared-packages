import type { AdapterCallContext, OutboundResult } from "./adapter";

/*
 * The events-poll port (FUT-7392), beside `adapter.ts` so that file stays
 * under its line budget; `adapter.ts` names it on `MarketplaceAdapter`.
 */

/**
 * One poll's answer (FUT-7392): the raw events, as a delivery would carry
 * them; the merchants the marketplace says the app may not poll (iFood's 403
 * refuses the WHOLE call for one of them); or the usual refusal and retry.
 */
export type EventsPollResult =
  | { kind: "events"; events: readonly unknown[] }
  | { kind: "unauthorized"; merchantIds: readonly string[] }
  | Exclude<OutboundResult, { kind: "accepted" }>;

/**
 * Reading the marketplace's pending events, beside its webhook (FUT-7392:
 * iFood's `GET /events/v1.0/events:polling`), through the software's own app
 * for the stores linked through it. Every polled event is acknowledged with
 * {@link MarketplaceAcknowledgement}, or the marketplace serves it again.
 */
export interface MarketplaceEventsPolling {
  /** At most this many merchants per call. */
  merchantsPerCall: number;
  /** Every pending event of these merchants, in one call. */
  poll(ctx: AdapterCallContext, merchantIds: readonly string[]): Promise<EventsPollResult>;
  /** The id the marketplace acknowledges a raw event by, or null when it carries none. */
  eventId(payload: unknown): string | null;
}

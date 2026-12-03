/**
 * What an integration attempt IS — vendor-neutral, host-neutral.
 *
 * One attempt is one exchange with something outside the process: a call
 * this process made (`outbound`) or a delivery it received (`inbound`, a
 * webhook). A walk over several providers or a retry loop is several
 * attempts that share their correlation ids, numbered from 1.
 */

/** Which way the exchange went. */
export type AttemptDirection = 'outbound' | 'inbound';

/**
 * How the attempt ended.
 *
 * - `ok` — the counterparty answered and the exchange did what it was for.
 * - `refused` — the counterparty answered and declined (a 4xx, a business
 *   refusal, a signature that did not verify on an inbound delivery).
 * - `failure` — the counterparty or the transport failed (a 5xx, a network
 *   error, a response that could not be read).
 * - `timeout` — no answer within the caller's deadline.
 *
 * Every outcome but `ok` counts as a failure for sampling and retention: it
 * is never sampled out and it is kept for the longer window.
 */
export type AttemptOutcome = 'ok' | 'failure' | 'timeout' | 'refused';

export const ATTEMPT_OUTCOMES: readonly AttemptOutcome[] = ['ok', 'failure', 'timeout', 'refused'];

/**
 * The ids that tie an attempt to the caller's own records, by kind: a map
 * such as `{ order: 'o_1', payment: 'p_9' }`. Kinds are the caller's words;
 * the library only requires them to be short identifiers. One attempt may
 * carry several, and each one is a key the timeline can be asked for.
 */
export type CorrelationIds = Readonly<Record<string, string>>;

/** A single correlation key: the timeline is asked for one of these. */
export interface CorrelationRef {
  readonly kind: string;
  readonly value: string;
}

/** Header names lower-cased, one string value each. */
export type HeaderMap = Readonly<Record<string, string>>;

export interface AttemptRequest {
  readonly method?: string;
  readonly url?: string;
  readonly headers?: HeaderMap;
  /** Optional: a metadata-only integration records no body at all. */
  readonly body?: unknown;
}

export interface AttemptResponse {
  readonly status?: number;
  readonly headers?: HeaderMap;
  /** Optional: a metadata-only integration records no body at all. */
  readonly body?: unknown;
}

/** A structured error: never a stack, never the raw thrown object. */
export interface AttemptError {
  /**
   * What failures are grouped by: `timeout`, `network`, `http_4xx_auth`,
   * `http_4xx`, `http_5xx`, or the error's own class (`StripeCardError`).
   */
  readonly class: string;
  readonly message: string;
  /** A provider or transport code, when there is one. */
  readonly code?: string;
}

/**
 * Small scalar facts about one attempt that are neither request nor
 * response: an inbound delivery's verdict (`{ verdict: 'refused', reason:
 * 'bad_signature', signer: 'v1' }`), a provider's decision code. At most 16
 * keys; values are strings (up to 256 characters), numbers, booleans or
 * null. Redacted like everything else: a key that names a credential loses
 * its value.
 */
export type AttemptMetaFields = Readonly<Record<string, string | number | boolean | null>>;

/** What a caller hands to `record()`. Missing ids and numbers are filled. */
export interface AttemptInput {
  /** Generated when absent. */
  readonly id?: string;
  /** The external system, in the caller's words (`stripe`, `whatsapp`). */
  readonly integration: string;
  /** What was asked of it (`charge.create`, `webhook.delivery`). */
  readonly operation: string;
  readonly correlation?: CorrelationIds;
  /** Stored by value for filtering only; never a relation. */
  readonly tenantId?: string | null;
  /** 1-based; defaults to 1. */
  readonly attempt?: number;
  readonly direction: AttemptDirection;
  readonly startedAt: Date;
  readonly durationMs: number;
  readonly outcome: AttemptOutcome;
  readonly request?: AttemptRequest;
  readonly response?: AttemptResponse;
  readonly error?: AttemptError;
  readonly meta?: AttemptMetaFields;
}

/**
 * The record every sink receives: already validated, REDACTED and capped,
 * with its expiry computed. A sink never sees an `AttemptInput`.
 */
export interface IntegrationAttempt {
  readonly id: string;
  readonly integration: string;
  readonly operation: string;
  readonly correlation: CorrelationIds;
  readonly tenantId: string | null;
  readonly attempt: number;
  readonly direction: AttemptDirection;
  readonly startedAt: Date;
  readonly durationMs: number;
  readonly outcome: AttemptOutcome;
  readonly request?: AttemptRequest;
  readonly response?: AttemptResponse;
  readonly error?: AttemptError;
  /** Present only when the caller gave at least one valid field. */
  readonly meta?: AttemptMetaFields;
  /** When the retention window ends; a prune deletes rows past it. */
  readonly expiresAt: Date;
}

/** True for every outcome that must never be sampled out. */
export function isFailureOutcome(outcome: AttemptOutcome): boolean {
  return outcome !== 'ok';
}

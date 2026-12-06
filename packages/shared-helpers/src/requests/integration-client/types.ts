/**
 * Types of the integration client (FUT-6124). Kept apart from the runtime so a
 * caller can type a port of the client's shape without importing any code.
 */

/** The fetch the host hands in. Pass the one the host already records through. */
export type IntegrationFetch = (input: string, init: RequestInit) => Promise<Response>;

export interface IntegrationRetryOptions {
  /** Total attempts, the first one included. 1 disables retries. */
  maxAttempts: number;
  /** The backoff ceiling of the first retry; doubles on each further one. */
  baseDelayMs: number;
  /** No wait (backoff or `Retry-After`) is ever longer than this. */
  maxDelayMs: number;
}

/** One finished attempt, handed to `onAttempt`. Numbered from 1. */
export interface IntegrationAttempt {
  integration: string;
  attempt: number;
  method: string;
  url: string;
  status?: number;
  error?: Error;
  durationMs: number;
  /** Whether the client will try again after this attempt. */
  willRetry: boolean;
}

export type IntegrationHeaders = Record<string, string>;

/** What `refusedBeforeProvider` is shown of a non-2xx answer: its status and headers. */
export interface IntegrationAnswerShell {
  status: number;
  headers: Headers;
}

export interface IntegrationClientOptions {
  /** The integration's name; carried on every error and attempt. */
  name: string;
  baseUrl: string;
  fetch: IntegrationFetch;
  /** Sent on every request (an `Authorization` header, say). A function is read per request. */
  headers?: IntegrationHeaders | (() => IntegrationHeaders | Promise<IntegrationHeaders>);
  /** Per-attempt timeout, response body included. */
  timeoutMs: number;
  /** Deadline for the whole call, every attempt and wait included. */
  totalTimeoutMs: number;
  retry?: IntegrationRetryOptions;
  /**
   * The error codes (on the error or anywhere in its `cause` chain) that prove
   * a request never left, so a call that is not safe to repeat (a POST with no
   * idempotency key) may still be retried after one. Replaces the default
   * (`DEFAULT_CONNECT_ERROR_CODES`: ECONNREFUSED, ENOTFOUND, EAI_AGAIN,
   * UND_ERR_CONNECT_TIMEOUT); pass a wider list only when every code in it
   * is raised before a byte of the request is written.
   */
  connectErrorCodes?: readonly string[];
  /**
   * An answer that proves the request never reached the provider: a CDN or
   * firewall in front of it refusing the call with its own page (an HTML 403
   * where the provider's API answers JSON, say). Such an answer is retried as
   * a connect error is, whatever the method, with the same backoff. Absent:
   * every non-2xx is the provider's own answer. A predicate that throws counts
   * as false.
   */
  refusedBeforeProvider?: (answer: IntegrationAnswerShell) => boolean;
  /** Injectable for tests. Defaults to a `setTimeout` wait. */
  sleep?: (ms: number) => Promise<void>;
  /** Injectable for tests. Defaults to `Math.random`. */
  random?: () => number;
  /** Injectable for tests. Defaults to `Date.now`. */
  now?: () => number;
  /** Called once per attempt. It must not throw; if it does, the error is swallowed. */
  onAttempt?: (attempt: IntegrationAttempt) => void;
}

export type IntegrationQueryValue = string | number | boolean | null | undefined;
export type IntegrationQuery = Record<string, IntegrationQueryValue | readonly IntegrationQueryValue[]>;

/** A body that can be sent again on a retry (no streams). */
export type IntegrationRawBody = string | Uint8Array | ArrayBuffer | URLSearchParams | Blob | FormData;

type BodyChoice =
  | { json?: undefined; form?: undefined; body?: undefined }
  | { json: unknown; form?: undefined; body?: undefined }
  | { json?: undefined; form: Record<string, IntegrationQueryValue>; body?: undefined }
  | { json?: undefined; form?: undefined; body: IntegrationRawBody };

export type IntegrationRequest = {
  method: string;
  /** Joined to `baseUrl`. */
  path: string;
  query?: IntegrationQuery;
  headers?: IntegrationHeaders;
  /** Sent as `Idempotency-Key`; makes a POST or PATCH safe to retry. */
  idempotencyKey?: string;
  /** Overrides the client's per-attempt timeout for this call. */
  timeoutMs?: number;
} & BodyChoice;

export interface IntegrationResponse<T> {
  status: number;
  headers: Headers;
  data: T;
}

export interface IntegrationClient {
  readonly name: string;
  request<T = unknown>(request: IntegrationRequest): Promise<IntegrationResponse<T>>;
}

import { parseData, providerCodeOf, trimBody } from './body';
import { buildInit, buildUrl } from './build';
import { IntegrationError, type IntegrationErrorKind } from './error';
import {
  DEFAULT_CONNECT_ERROR_CODES,
  DEFAULT_RETRY,
  backoffMs,
  isConnectError,
  isIdempotentMethod,
  isRetryableStatus,
  retryAfterMs,
} from './policy';
import type {
  IntegrationAnswerShell,
  IntegrationAttempt,
  IntegrationClient,
  IntegrationClientOptions,
  IntegrationHeaders,
  IntegrationRequest,
  IntegrationResponse,
  IntegrationRetryOptions,
} from './types';

/** What one failed attempt left behind. */
interface Failure {
  kind: IntegrationErrorKind;
  status?: number;
  text?: string;
  retryAfter?: string | null;
  cause?: Error;
  /** The request provably never reached the provider (a connect error, or a refusal before it). */
  connect: boolean;
  /** The attempt was cut by the whole call's deadline. */
  deadline: boolean;
}

type AttemptResult = { ok: true; response: Response; text: string } | { ok: false; failure: Failure };

/** Everything one call shares across its attempts. */
interface Call {
  method: string;
  url: string;
  path: string;
  init: RequestInit;
  attemptTimeoutMs: number;
  deadline: number;
  /** POST/PATCH carrying an idempotency key, or an idempotent method. */
  safe: boolean;
}

interface Runtime {
  name: string;
  fetch: IntegrationClientOptions['fetch'];
  retry: IntegrationRetryOptions;
  /** The codes that prove a request never left (`connectErrorCodes`). */
  connectCodes: ReadonlySet<string>;
  /** `refusedBeforeProvider`: an answer that never reached the provider. */
  refusedBefore?: (answer: IntegrationAnswerShell) => boolean;
  sleep: (ms: number) => Promise<void>;
  random: () => number;
  now: () => number;
  onAttempt?: (attempt: IntegrationAttempt) => void;
}

const defaultSleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

/** Whether a non-2xx answer is a refusal before the provider; a throwing predicate counts as no. */
function refusedBefore(rt: Runtime, response: Response): boolean {
  try {
    return rt.refusedBefore?.({ status: response.status, headers: response.headers }) === true;
  } catch {
    return false;
  }
}

function toError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value));
}

async function runAttempt(rt: Runtime, call: Call): Promise<AttemptResult> {
  const remaining = call.deadline - rt.now();
  const limit = Math.min(call.attemptTimeoutMs, remaining);
  const deadline = remaining <= call.attemptTimeoutMs;
  if (limit <= 0) {
    return { ok: false, failure: { kind: 'timeout', cause: new Error('deadline exceeded'), connect: false, deadline: true } };
  }
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error(`timed out after ${limit} ms`));
  }, limit);
  try {
    const response = await rt.fetch(call.url, { ...call.init, signal: controller.signal });
    const text = await response.text();
    if (response.ok) return { ok: true, response, text };
    const retryAfter = response.headers.get('retry-after');
    const connect = refusedBefore(rt, response);
    return { ok: false, failure: { kind: 'http', status: response.status, text, retryAfter, connect, deadline: false } };
  } catch (error) {
    if (timedOut) {
      const cause = new Error(`timed out after ${limit} ms`, { cause: error });
      return { ok: false, failure: { kind: 'timeout', cause, connect: false, deadline } };
    }
    return { ok: false, failure: { kind: 'network', cause: toError(error), connect: isConnectError(error, rt.connectCodes), deadline: false } };
  } finally {
    clearTimeout(timer);
  }
}

function mayRetry(call: Call, failure: Failure): boolean {
  if (failure.deadline) return false;
  if (failure.kind === 'http') return failure.connect || (call.safe && isRetryableStatus(failure.status ?? 0));
  if (failure.kind === 'network') return call.safe || failure.connect;
  return call.safe;
}

/** The wait before the next attempt, or undefined when there is none. */
function nextDelay(rt: Runtime, call: Call, failure: Failure, attempt: number): number | undefined {
  if (attempt >= rt.retry.maxAttempts || !mayRetry(call, failure)) return undefined;
  const now = rt.now();
  const asked = retryAfterMs(failure.retryAfter ?? null, now);
  const delay = asked === undefined ? backoffMs(rt.retry, attempt, rt.random) : Math.min(asked, rt.retry.maxDelayMs);
  return now + delay < call.deadline ? delay : undefined;
}

function report(rt: Runtime, call: Call, attempt: number, result: AttemptResult, durationMs: number, willRetry: boolean): void {
  if (!rt.onAttempt) return;
  const status = result.ok ? result.response.status : result.failure.status;
  const error = result.ok ? undefined : result.failure.cause;
  try {
    rt.onAttempt({ integration: rt.name, attempt, method: call.method, url: call.url, status, error, durationMs, willRetry });
  } catch {
    // A host's hook never breaks the call it observes.
  }
}

function fail(rt: Runtime, call: Call, failure: Failure, attempts: number): IntegrationError {
  const text = failure.text ?? '';
  return new IntegrationError({
    integration: rt.name,
    method: call.method,
    path: call.path,
    kind: failure.kind,
    attempts,
    status: failure.status,
    providerCode: providerCodeOf(text),
    body: trimBody(text),
    cause: failure.cause,
    detail: failure.cause?.message,
  });
}

async function execute<T>(rt: Runtime, call: Call): Promise<IntegrationResponse<T>> {
  for (let attempt = 1; ; attempt++) {
    const startedAt = rt.now();
    const result = await runAttempt(rt, call);
    const durationMs = rt.now() - startedAt;
    if (result.ok) {
      report(rt, call, attempt, result, durationMs, false);
      const { response, text } = result;
      return { status: response.status, headers: response.headers, data: parseData(text, response.headers.get('content-type')) as T };
    }
    const delay = nextDelay(rt, call, result.failure, attempt);
    report(rt, call, attempt, result, durationMs, delay !== undefined);
    if (delay === undefined) throw fail(rt, call, result.failure, attempt);
    await rt.sleep(delay);
  }
}

async function resolveHeaders(headers: IntegrationClientOptions['headers']): Promise<IntegrationHeaders> {
  return typeof headers === 'function' ? headers() : (headers ?? {});
}

/**
 * The one client every outbound integration goes through (ADR 0441 in the
 * host). It retries only when a retry cannot duplicate a side effect, honours
 * `Retry-After`, times out each attempt and the whole call, and throws a typed
 * {@link IntegrationError}. It logs nothing itself: the host passes the
 * `fetch` it already records through, so every attempt is one recorded call.
 * Importing it has no global side effect.
 */
export function createIntegrationClient(options: IntegrationClientOptions): IntegrationClient {
  const rt: Runtime = {
    name: options.name,
    fetch: options.fetch,
    retry: options.retry ?? DEFAULT_RETRY,
    connectCodes: new Set(options.connectErrorCodes ?? DEFAULT_CONNECT_ERROR_CODES),
    refusedBefore: options.refusedBeforeProvider,
    sleep: options.sleep ?? defaultSleep,
    random: options.random ?? Math.random,
    now: options.now ?? (() => Date.now()),
    onAttempt: options.onAttempt,
  };
  return {
    name: options.name,
    async request<T = unknown>(request: IntegrationRequest): Promise<IntegrationResponse<T>> {
      const method = request.method.toUpperCase();
      const call: Call = {
        method,
        url: buildUrl(options.baseUrl, request.path, request.query),
        // The error and its message never carry a query string, even one written into `path`.
        path: request.path.split(/[?#]/, 1)[0] ?? request.path,
        init: buildInit(method, await resolveHeaders(options.headers), request),
        attemptTimeoutMs: request.timeoutMs ?? options.timeoutMs,
        deadline: rt.now() + options.totalTimeoutMs,
        safe: isIdempotentMethod(method) || request.idempotencyKey !== undefined,
      };
      return execute<T>(rt, call);
    },
  };
}

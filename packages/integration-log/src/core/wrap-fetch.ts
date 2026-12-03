/**
 * `wrapFetch` — record every call through a fetch-like port.
 *
 * The wrapper has the wrapped function's exact signature and returns its
 * exact response or rethrows its exact error: the caller cannot tell it is
 * there. The response body is read from a CLONE, in the background, after
 * the response is already in the caller's hands, so recording adds no
 * latency; a body that does not arrive within the read budget is recorded
 * as absent rather than holding the record back.
 *
 * `captureBodies: false` records method, URL, headers, status and timing
 * only — the shape for an integration whose bodies are someone's words
 * (a messaging channel) and must not be stored at all.
 */
import type { HeadersInput } from './capture';
import { isTextual, normalizeHeaders, requestBodyText } from './capture';
import type { AttemptMeta, ExchangeCapture } from './recorder';
import type { AttemptRequest, AttemptResponse } from './types';

export interface FetchResponseLike {
  readonly status: number;
  readonly headers?: unknown;
  clone?(): { text(): Promise<string> };
}

export type FetchLike<A extends unknown[], R> = (...args: A) => Promise<R>;

export interface FetchCallMeta extends AttemptMeta {
  /** Default true. False records no request or response body. */
  readonly captureBodies?: boolean;
}

const BODY_READ_BUDGET_MS = 5_000;

interface RequestLike {
  readonly url: string;
  readonly method?: string;
  readonly headers?: HeadersInput;
}

interface InitLike {
  readonly method?: string;
  readonly headers?: HeadersInput;
  readonly body?: unknown;
}

function urlOf(input: unknown): string | undefined {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return (input as RequestLike | null)?.url;
}

function requestLikeOf(input: unknown): RequestLike | undefined {
  return typeof input === 'object' && input !== null && 'url' in input ? (input as RequestLike) : undefined;
}

function methodOf(init: InitLike | undefined, requestLike: RequestLike | undefined): string {
  return init?.method ?? requestLike?.method ?? 'GET';
}

function requestOf(args: readonly unknown[], captureBodies: boolean): AttemptRequest {
  const [input, init] = args as [unknown, InitLike | undefined];
  const requestLike = requestLikeOf(input);
  const url = urlOf(input);
  const headers = normalizeHeaders(init?.headers ?? requestLike?.headers);
  const body = captureBodies ? requestBodyText(init?.body) : undefined;
  return {
    method: methodOf(init, requestLike),
    ...(url !== undefined ? { url } : {}),
    ...(headers ? { headers } : {}),
    ...(body !== undefined ? { body } : {}),
  };
}

function safeRequestOf(args: readonly unknown[], captureBodies: boolean): AttemptRequest | undefined {
  try {
    return requestOf(args, captureBodies);
  } catch {
    return undefined;
  }
}

/** The recorder's meta, without the wrapper-only `captureBodies` flag. */
function attemptMetaOf(callMeta: FetchCallMeta): AttemptMeta {
  return {
    integration: callMeta.integration,
    operation: callMeta.operation,
    ...(callMeta.correlation ? { correlation: callMeta.correlation } : {}),
    ...(callMeta.tenantId !== undefined ? { tenantId: callMeta.tenantId } : {}),
    ...(callMeta.attempt !== undefined ? { attempt: callMeta.attempt } : {}),
  };
}

async function bodyOf(response: FetchResponseLike, headers: Record<string, string> | undefined): Promise<string | undefined> {
  if (!response.clone || !isTextual(headers?.['content-type'])) return undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const budget = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), BODY_READ_BUDGET_MS);
    (timer as { unref?: () => void }).unref?.();
  });
  try {
    const text = await Promise.race([response.clone().text(), budget]);
    return text === '' ? undefined : text;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

async function responseOf(response: FetchResponseLike, captureBodies: boolean): Promise<AttemptResponse> {
  let headers: Record<string, string> | undefined;
  try {
    headers = normalizeHeaders(response.headers as HeadersInput | undefined);
  } catch {
    headers = undefined;
  }
  const body = captureBodies ? await bodyOf(response, headers) : undefined;
  return {
    status: response.status,
    ...(headers ? { headers } : {}),
    ...(body !== undefined ? { body } : {}),
  };
}

function metaFor<A extends unknown[]>(
  meta: FetchCallMeta | ((...args: A) => FetchCallMeta),
  args: A,
): FetchCallMeta | null {
  try {
    return typeof meta === 'function' ? meta(...args) : meta;
  } catch {
    return null;
  }
}

/** Used by the recorder; `emit` is `recorder.recordExchange`, which never throws. */
export function createFetchWrapper<A extends unknown[], R extends FetchResponseLike>(
  fetch: FetchLike<A, R>,
  meta: FetchCallMeta | ((...args: A) => FetchCallMeta),
  clock: () => Date,
  emit: (meta: AttemptMeta, exchange: ExchangeCapture) => void,
): FetchLike<A, R> {
  return async (...args: A): Promise<R> => {
    const callMeta = metaFor(meta, args);
    if (!callMeta) return fetch(...args);
    const captureBodies = callMeta.captureBodies !== false;
    const attemptMeta = attemptMetaOf(callMeta);
    const startedAt = clock();
    const request = safeRequestOf(args, captureBodies);
    const elapsed = () => clock().getTime() - startedAt.getTime();
    let response: R;
    try {
      response = await fetch(...args);
    } catch (error) {
      emit(attemptMeta, { request, error, startedAt, durationMs: elapsed() });
      throw error;
    }
    const durationMs = elapsed();
    void responseOf(response, captureBodies).then(
      (captured) => emit(attemptMeta, { request, response: captured, startedAt, durationMs }),
      () => emit(attemptMeta, { request, response: { status: response.status }, startedAt, durationMs }),
    );
    return response;
  };
}

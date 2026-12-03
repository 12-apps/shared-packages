/**
 * `wrapFetch` — record every call through a fetch-like port.
 *
 * The wrapper has the wrapped function's exact signature and returns its
 * exact response or rethrows its exact error: the caller cannot tell it is
 * there. The response body is read from a CLONE, in the background, after
 * the response is already in the caller's hands, so recording adds no
 * latency.
 *
 * The read is BOUNDED: at most twice the body cap in bytes and at most five
 * seconds, and the clone is cancelled as soon as either is reached — a
 * long-lived stream is never read to its end, and the clone's buffered
 * branch cannot grow. An event stream is not read at all.
 *
 * `captureBodies: false` (per call here, or per integration in the policy)
 * records method, URL, headers, status and timing only — the shape for an
 * integration whose bodies are someone's words and must not be stored.
 */
import type { HeadersInput } from './capture';
import { isTextual, normalizeHeaders, requestBodyText } from './capture';
import type { AttemptMeta, ExchangeCapture } from './recorder';
import type { AttemptRequest, AttemptResponse } from './types';

interface StreamReaderLike {
  read(): Promise<{ readonly done: boolean; readonly value?: Uint8Array }>;
  cancel(reason?: unknown): Promise<void>;
}

interface ResponseCloneLike {
  text(): Promise<string>;
  readonly body?: { getReader(): StreamReaderLike } | null;
}

export interface FetchResponseLike {
  readonly status: number;
  readonly headers?: unknown;
  clone?(): ResponseCloneLike;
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

const TIMED_OUT = Symbol('timed-out');

/** Up to `limitBytes` of the stream, then cancel it — whether it ended, overflowed or stalled. */
async function readStream(reader: StreamReaderLike, limitBytes: number, budget: Promise<typeof TIMED_OUT>): Promise<string> {
  const decoder = new TextDecoder();
  let text = '';
  let bytes = 0;
  try {
    while (bytes < limitBytes) {
      const chunk = await Promise.race([reader.read(), budget]);
      if (chunk === TIMED_OUT || chunk.done) break;
      bytes += chunk.value?.byteLength ?? 0;
      text += decoder.decode(chunk.value, { stream: true });
    }
    return text;
  } finally {
    reader.cancel().catch(() => undefined);
  }
}

async function readClone(clone: ResponseCloneLike, limitBytes: number, budget: Promise<typeof TIMED_OUT>): Promise<string | undefined> {
  const reader = clone.body?.getReader();
  if (reader) return readStream(reader, limitBytes, budget);
  const text = await Promise.race([clone.text(), budget]);
  return text === TIMED_OUT ? undefined : text.slice(0, limitBytes);
}

function isReadable(contentType: string | undefined): boolean {
  return isTextual(contentType) && !/event-stream/i.test(contentType ?? '');
}

async function bodyOf(response: FetchResponseLike, headers: Record<string, string> | undefined, limitBytes: number): Promise<string | undefined> {
  if (!response.clone || !isReadable(headers?.['content-type'])) return undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const budget = new Promise<typeof TIMED_OUT>((resolve) => {
    timer = setTimeout(() => resolve(TIMED_OUT), BODY_READ_BUDGET_MS);
    (timer as { unref?: () => void }).unref?.();
  });
  try {
    const text = await readClone(response.clone(), limitBytes, budget);
    return text === '' ? undefined : text;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

async function responseOf(response: FetchResponseLike, captureBodies: boolean, limitBytes: number): Promise<AttemptResponse> {
  let headers: Record<string, string> | undefined;
  try {
    headers = normalizeHeaders(response.headers as HeadersInput | undefined);
  } catch {
    headers = undefined;
  }
  const body = captureBodies ? await bodyOf(response, headers, limitBytes) : undefined;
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

export interface FetchWrapperDeps {
  readonly clock: () => Date;
  /** `recorder.recordExchange`, which never throws. */
  readonly emit: (meta: AttemptMeta, exchange: ExchangeCapture) => void;
  /** The integration's body policy; a call's `captureBodies: false` narrows it further. */
  readonly capturesBodies: (integration: string) => boolean;
  readonly readLimitBytes: number;
}

/** Used by the recorder. */
export function createFetchWrapper<A extends unknown[], R extends FetchResponseLike>(
  fetch: FetchLike<A, R>,
  meta: FetchCallMeta | ((...args: A) => FetchCallMeta),
  { clock, emit, capturesBodies, readLimitBytes }: FetchWrapperDeps,
): FetchLike<A, R> {
  return async (...args: A): Promise<R> => {
    const callMeta = metaFor(meta, args);
    if (!callMeta) return fetch(...args);
    const captureBodies = callMeta.captureBodies !== false && capturesBodies(String(callMeta.integration));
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
    void responseOf(response, captureBodies, readLimitBytes).then(
      (captured) => emit(attemptMeta, { request, response: captured, startedAt, durationMs }),
      () => emit(attemptMeta, { request, response: { status: response.status }, startedAt, durationMs }),
    );
    return response;
  };
}

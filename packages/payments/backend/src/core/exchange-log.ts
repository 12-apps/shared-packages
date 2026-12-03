/**
 * Every provider exchange, recorded in the host's integration log (FUT-572).
 *
 * The package depends on the RECORDER PORT only, declared here structurally
 * (a published payments package may import no sibling package): the host
 * builds one integration-log recorder with the sinks it chose — the
 * `@12-apps/integration-log` recorder satisfies this port as it is — and hands
 * it in (`PaymentsGatewayConfig.integrationLog`, `withIntegrationLog`).
 * Redaction, sampling, body caps, retention and sink isolation are the
 * recorder's, applied before any sink; what this module adds is WHAT to
 * record and under which ids. It never redacts, so a recorder that does not
 * is not a recorder to give it.
 *
 * The per-call context is an AsyncLocalStorage, like the homologação traffic
 * recorder (`traffic-recorder.ts`): the adapter call that is running knows the
 * provider, the operation and the correlation ids, and the wire call several
 * frames below it is where the request and response are. The root entry may
 * reach no Node builtin (`scripts/root-entry-browser-safe-gate.mjs`), so the
 * storage is taken from `process.getBuiltinModule` at runtime, and only once a
 * recorder has actually been configured: with no recorder anywhere in the
 * process, nothing here is ever created and every path below is the plain call
 * it wraps.
 *
 * BEST-EFFORT, everywhere. A recorder that throws, a sink that hangs, a body
 * that cannot be read: each is swallowed here or in the library, and the
 * exchange being recorded returns exactly what it returned before. No charge
 * may fail, or wait, because logging did.
 */

import { baseReference } from './reference';

/** Header names lower-cased, one value each. */
type ExchangeHeaders = Readonly<Record<string, string>>;

/** What was sent. Raw: the recorder redacts before any sink sees it. */
export interface AttemptRequest {
  readonly method?: string;
  readonly url?: string;
  readonly headers?: ExchangeHeaders;
  readonly body?: unknown;
}

/** What came back (for an inbound delivery: what the pipeline answered). */
export interface AttemptResponse {
  readonly status?: number;
  readonly headers?: ExchangeHeaders;
  readonly body?: unknown;
}

/** Which exchange this is, and whose. */
export interface ExchangeMeta {
  readonly integration: string;
  readonly operation: string;
  readonly correlation?: Readonly<Record<string, string>>;
  readonly tenantId?: string | null;
  readonly attempt?: number;
}

/** One exchange as the caller saw it; `error` is whatever was thrown. */
export interface ExchangeCapture {
  readonly request?: AttemptRequest;
  readonly response?: AttemptResponse;
  readonly error?: unknown;
  readonly startedAt: Date;
  readonly durationMs?: number;
  /** Absent: the recorder derives it from the status and the error. */
  readonly outcome?: 'ok' | 'failure' | 'timeout' | 'refused';
}

/**
 * The recorder port: `@12-apps/integration-log`'s `IntegrationRecorder`
 * satisfies it. Both calls must return at once and never throw; the package
 * guards them anyway.
 */
export interface PaymentsIntegrationLog {
  recordExchange(meta: ExchangeMeta, exchange: ExchangeCapture): void;
  recordInbound(meta: ExchangeMeta, delivery: ExchangeCapture): void;
}

/**
 * What a host hands in: the recorder itself, or a getter for it — the host's
 * process recorder, built on first use, passed as the function
 * (`withIntegrationLog(providers, integrationRecorder)`). A getter is called
 * per record, so nothing is built before the first exchange.
 */
export type PaymentsIntegrationLogSource = PaymentsIntegrationLog | (() => PaymentsIntegrationLog);

function resolveLog(source: PaymentsIntegrationLogSource): PaymentsIntegrationLog {
  return typeof source === 'function' ? source() : source;
}

/**
 * The record's ids, with `payment` = the payable's handle ({@link baseReference})
 * of the `order` they name, unless they already carry one. The package records
 * a charge's REFERENCE as `order`, and that is `<handle>--<n>` from the second
 * attempt on, so a failover walk would otherwise be several timelines; with
 * `payment`, one query (kind `payment`, value the pedido id) returns the walk,
 * the probes, the webhook back and the refreshes.
 */
export function withPaymentCorrelation(correlation: Readonly<Record<string, string>>): Readonly<Record<string, string>> {
  const order = correlation['order'];
  if (!order || correlation['payment']) return correlation;
  return { ...correlation, payment: baseReference(order) };
}

/** Hand one inbound delivery to the log, under the payment's ids. Never throws. */
export function emitInbound(source: PaymentsIntegrationLogSource, meta: ExchangeMeta, delivery: ExchangeCapture): void {
  try {
    resolveLog(source).recordInbound({ ...meta, correlation: withPaymentCorrelation(meta.correlation ?? {}) }, delivery);
  } catch {
    // Best-effort: the delivery's own answer never depends on its record.
  }
}

/**
 * Exchanges made while an operation runs, held until it settles so the ids its
 * answer names can join them. Each capture travels with the context it was
 * made in (its own operation and ids).
 */
export interface ExchangeCollector {
  add(capture: Promise<ExchangeCapture>, context: ExchangeContext): void;
}

/** What the running call knows about the exchanges it makes. */
export interface ExchangeContext {
  readonly log?: PaymentsIntegrationLogSource;
  /** The provider (`pagbank`); absent, the wire call's host name stands in. */
  readonly integration?: string;
  readonly operation?: string;
  /** Prepended to the adapter operation: `activation` → `activation.charge.create`. */
  readonly operationPrefix?: string;
  readonly correlation?: Readonly<Record<string, string>>;
  readonly tenantId?: string | null;
  /** The walk's attempt number, 1-based. */
  readonly attempt?: number;
  readonly collector?: ExchangeCollector;
}

interface ContextStorage {
  getStore(): ExchangeContext | undefined;
  run<T>(store: ExchangeContext, fn: () => T): T;
}

type AsyncHooksLike = { AsyncLocalStorage?: new () => ContextStorage } | undefined;

/** `undefined`: never asked for. `null`: asked for, and this runtime has none. */
let storage: ContextStorage | null | undefined;

function createStorage(): ContextStorage | null {
  try {
    const runtime = (globalThis as { process?: { getBuiltinModule?: (id: string) => unknown } }).process;
    const hooks = runtime?.getBuiltinModule?.('node:async_hooks') as AsyncHooksLike;
    return hooks?.AsyncLocalStorage ? new hooks.AsyncLocalStorage() : null;
  } catch {
    return null;
  }
}

/** Called wherever a recorder is configured: from then on, contexts are kept. */
export function enableExchangeContext(): void {
  if (storage === undefined) storage = createStorage();
  if (storage === null) warnUnavailable();
}

let warned = false;

/** A recorder was given and nothing can be recorded: say so, once, rather than record nothing in silence. */
function warnUnavailable(): void {
  if (warned) return;
  warned = true;
  (globalThis as { console?: { warn?: (message: string) => void } }).console?.warn?.(
    '[payments] integration log configured, but this runtime offers no AsyncLocalStorage ' +
      '(process.getBuiltinModule needs Node >= 22.3, the engines floor): nothing will be recorded.',
  );
}

/** Whether any recorder has been configured in this process (the absent-recorder invariant). */
export function exchangeContextEnabled(): boolean {
  return storage !== undefined;
}

/** The running call's context — undefined whenever no recorder was ever configured. */
export function currentExchangeContext(): ExchangeContext | undefined {
  return storage ? storage.getStore() : undefined;
}

function mergeContext(outer: ExchangeContext | undefined, inner: ExchangeContext): ExchangeContext {
  const correlation = { ...outer?.correlation, ...inner.correlation };
  return { ...outer, ...inner, correlation };
}

/**
 * Run `fn` with `partial` layered over the current context (correlation ids
 * merge, everything else is replaced). A pass-through while no recorder has
 * been configured in this process.
 */
export function withExchangeContext<T>(partial: ExchangeContext, fn: () => T): T {
  if (!storage) return fn();
  return storage.run(mergeContext(storage.getStore(), partial), fn);
}

/**
 * Run `fn` with every provider exchange it makes recorded on `log` — for a
 * flow that calls a provider outside the gateway and the registry (the
 * platform's homologação anexo, its Connect application lookup).
 */
export function recordPaymentExchanges<T>(
  log: PaymentsIntegrationLogSource | undefined,
  fn: () => T,
  context: Omit<ExchangeContext, 'log' | 'collector'> = {},
): T {
  if (!log) return fn();
  enableExchangeContext();
  return withExchangeContext({ ...context, log, collector: undefined }, fn);
}

/** A merchant's tenant id, as the log filters by it. The platform has none. */
export function tenantOf(merchant: { kind: string; id: string }): string | null {
  return merchant.kind === 'TENANT' ? merchant.id : null;
}

/** The record's operation: the context's own, under its prefix. */
function operationOf(context: ExchangeContext): string {
  const operation = context.operation ?? 'http';
  return context.operationPrefix ? `${context.operationPrefix}.${operation}` : operation;
}

function integrationOf(context: ExchangeContext, url: string | undefined): string {
  if (context.integration) return context.integration;
  try {
    return url ? new URL(url).hostname || 'payments' : 'payments';
  } catch {
    return 'payments';
  }
}

/** Hand one capture to the log, under the context's ids. Never throws. */
export function emitExchange(
  context: ExchangeContext,
  capture: ExchangeCapture,
  extraCorrelation: Readonly<Record<string, string>> = {},
): void {
  if (!context.log) return;
  try {
    resolveLog(context.log).recordExchange(
      {
        integration: integrationOf(context, capture.request?.url),
        operation: operationOf(context),
        correlation: withPaymentCorrelation({ ...context.correlation, ...extraCorrelation }),
        tenantId: context.tenantId ?? null,
        ...(context.attempt ? { attempt: context.attempt } : {}),
      },
      capture,
    );
  } catch {
    // Best-effort: a recorder that throws is a recorder that did not record.
  }
}

/** The wire call's request, as `fetch` and the mTLS transport both take it. */
interface ExchangeInit {
  readonly method?: string;
  readonly headers?: unknown;
  readonly body?: unknown;
}

interface ExchangeOptions {
  /**
   * Default true. False records status and timing without the response body —
   * for an answer that is a person's record rather than a payment's (the
   * legacy notification XML carries the buyer's document and address in
   * fields no key-based redaction can name).
   */
  readonly responseBody?: boolean;
}

function headersOf(input: unknown): Record<string, string> | undefined {
  if (!input) return undefined;
  const out: Record<string, string> = {};
  new Headers(input as ConstructorParameters<typeof Headers>[0]).forEach((value, name) => {
    out[name] = value;
  });
  return out;
}

function requestOf(url: string, init: ExchangeInit): AttemptRequest | undefined {
  try {
    const headers = headersOf(init.headers);
    return {
      method: init.method ?? 'GET',
      url,
      ...(headers ? { headers } : {}),
      ...(typeof init.body === 'string' ? { body: init.body } : {}),
    };
  } catch {
    return { method: init.method ?? 'GET', url };
  }
}

const BODY_READ_BUDGET_MS = 5_000;
/**
 * The most of a response body read for the log. Provider answers are a few KiB;
 * a body past this is NOT cut (a truncated JSON document could no longer be
 * redacted by key) but replaced by a marker, and the clone is cancelled.
 */
export const MAX_RECORDED_BODY_BYTES = 64 * 1024;
const TEXTUAL = /(json|text|xml|x-www-form-urlencoded|javascript)/i;

type BodyReader = ReadableStreamDefaultReader<Uint8Array>;

function release(copy: Response, reader?: BodyReader): void {
  void (reader ? reader.cancel() : copy.body?.cancel())?.catch(() => undefined);
}

/** Every chunk of the body up to the cap; null once the cap is passed (the reader is then cancelled). */
async function chunksWithin(reader: BodyReader): Promise<Uint8Array[] | null> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return chunks;
    size += value.byteLength;
    if (size > MAX_RECORDED_BODY_BYTES) return null;
    chunks.push(value);
  }
}

function decode(chunks: Uint8Array[]): string {
  const decoder = new TextDecoder();
  return chunks.map((chunk) => decoder.decode(chunk, { stream: true })).join('') + decoder.decode();
}

async function readCapped(copy: Response, reader: BodyReader): Promise<string | undefined> {
  const chunks = await chunksWithin(reader);
  if (chunks === null) {
    release(copy, reader);
    return `[body over ${MAX_RECORDED_BODY_BYTES} bytes, not recorded]`;
  }
  const text = decode(chunks);
  return text === '' ? undefined : text;
}

/**
 * The response body as text, read from a clone within a time budget and a
 * byte cap; never throws. A clone that will not be read (not text, past the
 * budget, past the cap) is cancelled so the tee stops buffering it.
 */
async function bodyText(copy: Response | null): Promise<string | undefined> {
  if (!copy) return undefined;
  const type = copy.headers.get('content-type');
  if ((type && !TEXTUAL.test(type)) || !copy.body) {
    release(copy);
    return undefined;
  }
  const reader = copy.body.getReader();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const budget = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => {
      release(copy, reader);
      resolve(undefined);
    }, BODY_READ_BUDGET_MS);
    (timer as { unref?: () => void }).unref?.();
  });
  try {
    return await Promise.race([readCapped(copy, reader), budget]);
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

function cloneOf(response: Response, wanted: boolean): Response | null {
  if (!wanted) return null;
  try {
    return response.clone();
  } catch {
    return null;
  }
}

async function responseOf(response: Response, copy: Response | null): Promise<AttemptResponse> {
  const body = await bodyText(copy);
  let headers: Record<string, string> | undefined;
  try {
    headers = headersOf(response.headers);
  } catch {
    headers = undefined;
  }
  return { status: response.status, ...(headers ? { headers } : {}), ...(body !== undefined ? { body } : {}) };
}

function deliver(context: ExchangeContext, capture: Promise<ExchangeCapture>): void {
  if (context.collector) {
    context.collector.add(capture, context);
    return;
  }
  void capture.then((settled) => emitExchange(context, settled), () => undefined);
}

/**
 * One wire call, recorded when a recorder is in context. `send` makes the
 * call; its response is returned untouched (the body is read from a clone, in
 * the background) and its error rethrown untouched.
 */
export async function observedExchange(
  url: string,
  init: ExchangeInit,
  send: () => Promise<Response>,
  options: ExchangeOptions = {},
): Promise<Response> {
  const context = currentExchangeContext();
  if (!context?.log) return send();
  const startedAt = new Date();
  const request = requestOf(url, init);
  let response: Response;
  try {
    response = await send();
  } catch (error) {
    deliver(context, Promise.resolve({ request, error, startedAt, durationMs: Date.now() - startedAt.getTime() }));
    throw error;
  }
  const durationMs = Date.now() - startedAt.getTime();
  const copy = cloneOf(response, options.responseBody !== false);
  deliver(
    context,
    responseOf(response, copy).then(
      (captured) => ({ request, response: captured, startedAt, durationMs }),
      () => ({ request, response: { status: response.status }, startedAt, durationMs }),
    ),
  );
  return response;
}

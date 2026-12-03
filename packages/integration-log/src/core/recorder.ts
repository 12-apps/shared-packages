/**
 * The recorder: the one API a caller uses.
 *
 * `record()` is BEST-EFFORT and NEVER THROWS. It validates, samples, redacts
 * and caps synchronously, then hands the finished record to the sinks in a
 * microtask it never awaits: the caller's operation continues at once,
 * whatever the sinks do. Anything that goes wrong — an invalid input, a
 * throwing redaction rule, a sink that throws or hangs, a full in-flight
 * queue — is swallowed and COUNTED in `stats()`, never propagated. This is
 * the rule a payment attempt ledger holds: recording must never break the
 * operation being recorded.
 *
 * The three shapes a caller actually has:
 *
 * - a one-shot exchange — {@link IntegrationRecorder.recordExchange}, or
 *   {@link IntegrationRecorder.wrapFetch} around any fetch-like port;
 * - a multi-attempt walk (retries, failover across providers) —
 *   {@link IntegrationRecorder.startWalk}, which numbers the attempts;
 * - an inbound delivery (a webhook) — {@link IntegrationRecorder.recordInbound}.
 */
import { deriveOutcome, toAttemptError } from './capture';
import { fanOut } from './fanout';
import type { SinkOutcome } from './fanout';
import type { MutableCounters } from './normalize';
import { cappedExchange, cleanCorrelation, cleanMeta, defaultId, isValidInput } from './normalize';
import type { IntegrationLogPolicy, ResolvedPolicy } from './policy';
import { SUCCESS_SHARE_OF_IN_FLIGHT, capturesBodies, expiresAtFor, resolvePolicy, shouldKeep } from './policy';
import type { IntegrationLogSink } from './ports';
import type { RedactionRules, Redactor } from './redact';
import { createRedactor } from './redact';
import type {
  AttemptDirection,
  AttemptInput,
  AttemptMetaFields,
  AttemptRequest,
  AttemptResponse,
  CorrelationIds,
  IntegrationAttempt,
} from './types';
import { isFailureOutcome } from './types';
import { createFetchWrapper } from './wrap-fetch';
import type { FetchCallMeta, FetchLike, FetchResponseLike } from './wrap-fetch';

export interface SinkErrorEvent {
  readonly sink: string;
  readonly recordId: string;
  readonly reason: 'failed' | 'timedOut';
  readonly error?: unknown;
}

export interface RecorderOptions {
  /** Chosen by the host, in one place. May be empty (recording is then a no-op). */
  readonly sinks: readonly IntegrationLogSink[];
  readonly policy?: IntegrationLogPolicy;
  /** Rules ADDED to the base redaction set; the base cannot be turned off. */
  readonly redaction?: RedactionRules;
  /** Injected for tests; defaults to `new Date()`. */
  readonly clock?: () => Date;
  /** Injected for tests; defaults to `Math.random`. */
  readonly random?: () => number;
  /** Injected for tests; defaults to `crypto.randomUUID()`. */
  readonly generateId?: () => string;
  /**
   * Told about every sink failure. May be async; its own errors and
   * rejections are swallowed too.
   */
  readonly onSinkError?: (event: SinkErrorEvent) => unknown;
}

export interface SinkCounters {
  written: number;
  failed: number;
  timedOut: number;
}

export interface RecorderStats {
  /** Every call to `record()` and its helpers. */
  readonly received: number;
  /** Kept and handed to the sinks. */
  readonly recorded: number;
  /** Successes dropped by the sample rate. Never a failure. */
  readonly sampledOut: number;
  /** Refused: invalid input, an internal error, or the in-flight bound (successes first). */
  readonly dropped: number;
  /** Correlation entries removed for an invalid key or a value that looked sensitive. */
  readonly correlationRejected: number;
  /** `meta` entries removed: an invalid key, a non-scalar or over-long value, past 16 keys. */
  readonly metaRejected: number;
  /** Successful sink writes, all sinks together. */
  readonly written: number;
  readonly sinkFailed: number;
  readonly sinkTimedOut: number;
  /** Records whose fan-out has not settled yet. */
  readonly inFlight: number;
  readonly bySink: Readonly<Record<string, Readonly<SinkCounters>>>;
}

/** What identifies the attempts of one operation; the exchange comes per call. */
export interface AttemptMeta {
  readonly integration: string;
  readonly operation: string;
  readonly correlation?: CorrelationIds;
  readonly tenantId?: string | null;
  readonly attempt?: number;
}

/** One exchange as the caller saw it. `error` may be anything thrown. */
export interface ExchangeCapture {
  readonly request?: AttemptRequest;
  readonly response?: AttemptResponse;
  readonly error?: unknown;
  readonly startedAt: Date;
  /** Defaults to the time since `startedAt` on the recorder's clock. */
  readonly durationMs?: number;
  /** Defaults to what the status and error say (see `deriveOutcome`). */
  readonly outcome?: AttemptInput['outcome'];
  /** Small scalar facts: an inbound delivery's `verdict`, `reason`, `signer`. */
  readonly meta?: AttemptMetaFields;
}

export interface AttemptWalk {
  /** How many attempts this walk has recorded. */
  readonly attempts: number;
  /** Record the next attempt; `integration` may change per step (failover). */
  record(step: ExchangeCapture & { readonly integration?: string }): void;
}

export interface IntegrationRecorder {
  record(input: AttemptInput): void;
  recordExchange(meta: AttemptMeta, exchange: ExchangeCapture): void;
  recordInbound(meta: AttemptMeta, delivery: ExchangeCapture): void;
  startWalk(meta: Omit<AttemptMeta, 'attempt'> & { readonly direction?: AttemptDirection }): AttemptWalk;
  wrapFetch<A extends unknown[], R extends FetchResponseLike>(
    fetch: FetchLike<A, R>,
    meta: FetchCallMeta | ((...args: A) => FetchCallMeta),
  ): FetchLike<A, R>;
  /** Wait for every record handed to the sinks so far (shutdown, tests). */
  flush(): Promise<void>;
  stats(): RecorderStats;
}

function freshCounters(): MutableCounters {
  return {
    received: 0,
    recorded: 0,
    sampledOut: 0,
    dropped: 0,
    correlationRejected: 0,
    metaRejected: 0,
    written: 0,
    sinkFailed: 0,
    sinkTimedOut: 0,
  };
}

/** One redactor per integration that adds rules: the recorder's rules plus its own. */
function integrationRedactors(policy: ResolvedPolicy, base: RedactionRules | undefined): ReadonlyMap<string, Redactor> {
  const redactors = new Map<string, Redactor>();
  for (const [integration, override] of Object.entries(policy.integrations)) {
    const extra = override.redaction;
    if (!extra) continue;
    redactors.set(
      integration,
      createRedactor({
        keys: [...(base?.keys ?? []), ...(extra.keys ?? [])],
        values: [...(base?.values ?? []), ...(extra.values ?? [])],
      }),
    );
  }
  return redactors;
}

function optionalMeta(meta: AttemptMetaFields | undefined): { meta?: AttemptMetaFields } {
  return meta ? { meta } : {};
}

/** Postgres INT4: a duration or an attempt number past it would make the insert fail. */
const INT4_MAX = 2_147_483_647;

function clampInt(value: number, min: number): number {
  return Math.min(INT4_MAX, Math.max(min, Math.round(value)));
}

function countOutcome(counters: MutableCounters, result: SinkOutcome['result']): void {
  if (result === 'written') counters.written += 1;
  else if (result === 'failed') counters.sinkFailed += 1;
  else counters.sinkTimedOut += 1;
}

/**
 * The implementation. Every public member is an arrow-function field, so a
 * caller may destructure `{ record }` or pass `recorder.wrapFetch` around.
 */
class Recorder implements IntegrationRecorder {
  private readonly policy: ResolvedPolicy;
  private readonly redactor: Redactor;
  private readonly redactors: ReadonlyMap<string, Redactor>;
  private readonly sinks: readonly IntegrationLogSink[];
  private readonly clock: () => Date;
  private readonly random: () => number;
  private readonly generateId: () => string;
  private readonly counters = freshCounters();
  private readonly bySink: Record<string, SinkCounters> = {};
  private readonly inFlight = new Set<Promise<void>>();

  constructor(private readonly options: RecorderOptions) {
    this.policy = resolvePolicy(options.policy);
    this.redactor = createRedactor(options.redaction);
    this.redactors = integrationRedactors(this.policy, options.redaction);
    this.sinks = [...options.sinks];
    this.clock = options.clock ?? (() => new Date());
    this.random = options.random ?? Math.random;
    this.generateId = options.generateId ?? defaultId;
    for (const sink of this.sinks) this.bySink[sink.name] = { written: 0, failed: 0, timedOut: 0 };
  }

  /** Best-effort too: a throwing or rejecting observer is swallowed, never left unhandled. */
  private notify(event: SinkErrorEvent): void {
    const observer = this.options.onSinkError;
    if (!observer) return;
    void Promise.resolve()
      .then(() => observer(event))
      .catch(() => undefined);
  }

  private build(input: AttemptInput): IntegrationAttempt {
    const redactor = this.redactors.get(input.integration) ?? this.redactor;
    const policy = {
      maxBodyBytes: this.policy.maxBodyBytes,
      captureBodies: capturesBodies(this.policy, input.integration),
    };
    return {
      id: input.id ?? this.generateId(),
      integration: input.integration,
      operation: input.operation,
      correlation: cleanCorrelation(input.correlation, redactor, this.counters),
      tenantId: input.tenantId ?? null,
      attempt: clampInt(input.attempt ?? 1, 1),
      direction: input.direction,
      startedAt: input.startedAt,
      durationMs: clampInt(input.durationMs, 0),
      outcome: input.outcome,
      ...cappedExchange(input, redactor, policy),
      ...optionalMeta(cleanMeta(input.meta, redactor, this.counters)),
      expiresAt: expiresAtFor(this.policy, input.integration, input.outcome, this.clock()),
    };
  }

  private async dispatch(record: IntegrationAttempt): Promise<void> {
    const outcomes = await fanOut(this.sinks, record, this.policy.sinkTimeoutMs);
    for (const outcome of outcomes) {
      const sinkCounters = (this.bySink[outcome.sink] ??= { written: 0, failed: 0, timedOut: 0 });
      sinkCounters[outcome.result] += 1;
      countOutcome(this.counters, outcome.result);
      if (outcome.result !== 'written') {
        this.notify({ sink: outcome.sink, recordId: record.id, reason: outcome.result, error: outcome.error });
      }
    }
  }

  /** Whether one more record fits: successes stop at their share, failures at the bound. */
  private hasRoomFor(input: AttemptInput): boolean {
    const limit = isFailureOutcome(input.outcome)
      ? this.policy.maxInFlight
      : Math.floor(this.policy.maxInFlight * SUCCESS_SHARE_OF_IN_FLIGHT);
    return this.inFlight.size < limit;
  }

  /** Validate, sample, check room — all before redaction, which is the costly step. */
  private accept(input: AttemptInput): IntegrationAttempt | null {
    if (!input || !isValidInput(input)) {
      this.counters.dropped += 1;
      return null;
    }
    if (!shouldKeep(this.policy, input.integration, input.outcome, this.random)) {
      this.counters.sampledOut += 1;
      return null;
    }
    if (this.sinks.length > 0 && !this.hasRoomFor(input)) {
      this.counters.dropped += 1;
      return null;
    }
    const built = this.build(input);
    this.counters.recorded += 1;
    return built;
  }

  readonly record = (input: AttemptInput): void => {
    this.counters.received += 1;
    try {
      const built = this.accept(input);
      if (!built || this.sinks.length === 0) return;
      // A microtask, never awaited: even a synchronous sink runs after the
      // caller's own code has continued.
      const pending: Promise<void> = Promise.resolve()
        .then(() => this.dispatch(built))
        .catch(() => undefined)
        .finally(() => this.inFlight.delete(pending));
      this.inFlight.add(pending);
    } catch {
      this.counters.dropped += 1;
    }
  };

  private fromExchange(meta: AttemptMeta, exchange: ExchangeCapture, direction: AttemptDirection): AttemptInput {
    const error = exchange.error === undefined ? undefined : toAttemptError(exchange.error);
    return {
      ...meta,
      direction,
      startedAt: exchange.startedAt,
      durationMs: exchange.durationMs ?? this.clock().getTime() - exchange.startedAt.getTime(),
      outcome: exchange.outcome ?? deriveOutcome(exchange.response?.status, error),
      ...(exchange.request ? { request: exchange.request } : {}),
      ...(exchange.response ? { response: exchange.response } : {}),
      ...(error ? { error } : {}),
      ...(exchange.meta ? { meta: exchange.meta } : {}),
    };
  }

  private guarded(build: () => AttemptInput): void {
    let input: AttemptInput;
    try {
      input = build();
    } catch {
      this.counters.received += 1;
      this.counters.dropped += 1;
      return;
    }
    this.record(input);
  }

  readonly recordExchange = (meta: AttemptMeta, exchange: ExchangeCapture): void =>
    this.guarded(() => this.fromExchange(meta, exchange, 'outbound'));

  readonly recordInbound = (meta: AttemptMeta, delivery: ExchangeCapture): void =>
    this.guarded(() => this.fromExchange(meta, delivery, 'inbound'));

  readonly startWalk = (
    meta: Omit<AttemptMeta, 'attempt'> & { readonly direction?: AttemptDirection },
  ): AttemptWalk => {
    let attempts = 0;
    const { direction = 'outbound', ...rest } = meta;
    const guarded = (input: () => AttemptInput) => this.guarded(input);
    const fromExchange = (m: AttemptMeta, e: ExchangeCapture) => this.fromExchange(m, e, direction);
    return {
      get attempts() {
        return attempts;
      },
      record(step) {
        attempts += 1;
        const { integration, ...exchange } = step;
        const attempt = attempts;
        guarded(() => fromExchange({ ...rest, integration: integration ?? rest.integration, attempt }, exchange));
      },
    };
  };

  readonly wrapFetch = <A extends unknown[], R extends FetchResponseLike>(
    fetch: FetchLike<A, R>,
    meta: FetchCallMeta | ((...args: A) => FetchCallMeta),
  ): FetchLike<A, R> =>
    createFetchWrapper(fetch, meta, {
      clock: this.clock,
      emit: this.recordExchange,
      capturesBodies: (integration) => capturesBodies(this.policy, integration),
      readLimitBytes: this.policy.maxBodyBytes * 2,
    });

  readonly flush = async (): Promise<void> => {
    while (this.inFlight.size > 0) await Promise.allSettled([...this.inFlight]);
  };

  readonly stats = (): RecorderStats => {
    const bySink: Record<string, SinkCounters> = {};
    for (const [name, value] of Object.entries(this.bySink)) bySink[name] = { ...value };
    return { ...this.counters, inFlight: this.inFlight.size, bySink };
  };
}

/** Build the recorder. Throws only on an invalid policy, at construction. */
export function createIntegrationRecorder(options: RecorderOptions): IntegrationRecorder {
  return new Recorder(options);
}

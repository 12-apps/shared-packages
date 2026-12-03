/**
 * `@12-apps/integration-log` — every attempt against an external
 * integration, recorded and diagnosable.
 *
 * ```ts
 * import { createIntegrationRecorder } from '@12-apps/integration-log';
 * import { createConsoleSink } from '@12-apps/integration-log/sinks';
 *
 * const recorder = createIntegrationRecorder({ sinks: [createConsoleSink()] });
 * const fetchProvider = recorder.wrapFetch(fetch, {
 *   integration: 'acme-pay',
 *   operation: 'charge.create',
 *   correlation: { payment: paymentId },
 * });
 * ```
 *
 * The root entry is the domain-free core: the attempt model, the recorder,
 * redaction and policy. No database, no framework, no Node builtin. Sinks
 * are on `./sinks` (and `./file`), the read side on `./query`, the wiring
 * manifest on `./manifest`.
 */
export type {
  AttemptDirection,
  AttemptError,
  AttemptInput,
  AttemptOutcome,
  AttemptRequest,
  AttemptResponse,
  CorrelationIds,
  CorrelationRef,
  HeaderMap,
  IntegrationAttempt,
} from './core/types';
export { ATTEMPT_OUTCOMES, isFailureOutcome } from './core/types';
export type { IntegrationLogReader, IntegrationLogSink } from './core/ports';
export { readerOf } from './core/ports';
export { createIntegrationRecorder } from './core/recorder';
export type {
  AttemptMeta,
  AttemptWalk,
  ExchangeCapture,
  IntegrationRecorder,
  RecorderOptions,
  RecorderStats,
  SinkCounters,
  SinkErrorEvent,
} from './core/recorder';
export type { FetchCallMeta, FetchLike, FetchResponseLike } from './core/wrap-fetch';
export { deriveOutcome, normalizeHeaders, toAttemptError } from './core/capture';
export type { HeadersInput } from './core/capture';
export { createRedactor, normalizeKey, redactionMarker } from './core/redact';
export type { RedactionKind, RedactionRules, Redactor } from './core/redact';
export {
  DEFAULT_FAILURE_RETENTION_MS,
  DEFAULT_MAX_BODY_BYTES,
  DEFAULT_MAX_IN_FLIGHT,
  DEFAULT_SINK_TIMEOUT_MS,
  DEFAULT_SUCCESS_RETENTION_MS,
  DEFAULT_SUCCESS_SAMPLE_RATE,
  IntegrationLogConfigError,
  capBody,
  expiresAtFor,
  isExpired,
  resolvePolicy,
  retentionCutoffs,
  retentionMs,
  shouldKeep,
} from './core/policy';
export type {
  IntegrationLogPolicy,
  IntegrationPolicyOverride,
  ResolvedPolicy,
  RetentionWindows,
  TruncatedBody,
} from './core/policy';
export { deliverToSink, fanOut } from './core/fanout';
export type { SinkOutcome, SinkResult } from './core/fanout';

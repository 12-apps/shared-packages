/**
 * Input validation and the redact-then-cap pass, applied to every attempt
 * before it is handed to any sink.
 */
import { statusError } from './capture';
import { capBody, capHeaders, precapBody } from './policy';
import type { Redactor } from './redact';
import { redactExchange } from './redact-exchange';
import type {
  AttemptError,
  AttemptInput,
  AttemptMetaFields,
  AttemptRequest,
  AttemptResponse,
  CorrelationIds,
} from './types';
import { ATTEMPT_OUTCOMES } from './types';

export interface MutableCounters {
  received: number;
  recorded: number;
  sampledOut: number;
  dropped: number;
  correlationRejected: number;
  metaRejected: number;
  written: number;
  sinkFailed: number;
  sinkTimedOut: number;
}

const NAME = /^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,127}$/;
const CORRELATION_KEY = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/;
const MAX_CORRELATION_KEYS = 16;
const MAX_CORRELATION_VALUE = 256;

export function defaultId(): string {
  const cryptoLike = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (cryptoLike?.randomUUID) return cryptoLike.randomUUID();
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;
}

function isValidIdentity(input: AttemptInput): boolean {
  return (
    NAME.test(String(input.integration)) &&
    NAME.test(String(input.operation)) &&
    (input.direction === 'outbound' || input.direction === 'inbound') &&
    ATTEMPT_OUTCOMES.includes(input.outcome)
  );
}

function isValidTiming(input: AttemptInput): boolean {
  return (
    input.startedAt instanceof Date &&
    !Number.isNaN(input.startedAt.getTime()) &&
    Number.isFinite(input.durationMs) &&
    (input.attempt === undefined || (Number.isInteger(input.attempt) && input.attempt >= 1))
  );
}

export function isValidInput(input: AttemptInput): boolean {
  return isValidIdentity(input) && isValidTiming(input);
}

export function cleanCorrelation(
  input: CorrelationIds | undefined,
  redactor: Redactor,
  counters: MutableCounters,
): CorrelationIds {
  const output: Record<string, string> = {};
  for (const [kind, value] of Object.entries(input ?? {})) {
    const valid =
      Object.keys(output).length < MAX_CORRELATION_KEYS &&
      CORRELATION_KEY.test(kind) &&
      typeof value === 'string' &&
      value.length > 0 &&
      value.length <= MAX_CORRELATION_VALUE &&
      !redactor.isSensitiveText(value, { heuristics: false });
    if (valid) output[kind] = value;
    else counters.correlationRejected += 1;
  }
  return output;
}

type Exchange = { request?: AttemptRequest; response?: AttemptResponse; error?: AttemptError };

function cutBody<T extends AttemptRequest | AttemptResponse>(part: T | undefined, maxBodyBytes: number): { part: T | undefined; bytes?: number } {
  if (part?.body === undefined) return { part };
  const { body, bytes } = precapBody(part.body, maxBodyBytes);
  return { part: { ...part, body }, bytes };
}

function withoutBody<T extends AttemptRequest | AttemptResponse>(part: T | undefined): T | undefined {
  if (!part) return part;
  const copy: { body?: unknown } = { ...part };
  delete copy.body;
  return copy as T;
}

/** Each body cut to its head before redaction, with the real size kept for the stored preview. */
function precapped(exchange: Exchange, maxBodyBytes: number): { exchange: Exchange; bytes: { request?: number; response?: number } } {
  const cut = <T extends AttemptRequest | AttemptResponse>(part: T | undefined) => cutBody(part, maxBodyBytes);
  const request = cut(exchange.request);
  const response = cut(exchange.response);
  return {
    exchange: { request: request.part, response: response.part, error: exchange.error },
    bytes: { request: request.bytes, response: response.bytes },
  };
}

/**
 * Bodies cut, then redacted, then capped. `captureBodies: false` removes the
 * bodies before anything reads them: metadata only.
 */
const MAX_META_KEYS = 16;
const MAX_META_STRING = 256;

function isMetaValue(value: unknown): value is string | number | boolean | null {
  return (
    value === null ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value)) ||
    (typeof value === 'string' && value.length <= MAX_META_STRING)
  );
}

/** Valid keys and scalar values only, then redacted (key classifier and value patterns). */
export function cleanMeta(
  input: AttemptMetaFields | undefined,
  redactor: Redactor,
  counters: MutableCounters,
): AttemptMetaFields | undefined {
  const kept: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(input ?? {})) {
    if (Object.keys(kept).length < MAX_META_KEYS && CORRELATION_KEY.test(key) && isMetaValue(value)) kept[key] = value;
    else counters.metaRejected += 1;
  }
  if (Object.keys(kept).length === 0) return undefined;
  return redactor.value(kept) as AttemptMetaFields;
}

export function cappedExchange(
  input: AttemptInput,
  redactor: Redactor,
  policy: { readonly maxBodyBytes: number; readonly captureBodies: boolean },
): Exchange {
  const error = input.error ?? (input.outcome !== 'ok' && input.response?.status !== undefined
    ? statusError(input.response.status)
    : undefined);
  const withoutBodies = <T extends AttemptRequest | AttemptResponse>(part: T | undefined): T | undefined =>
    policy.captureBodies ? part : withoutBody(part);
  const { exchange, bytes } = precapped(
    { request: withoutBodies(input.request), response: withoutBodies(input.response), error },
    policy.maxBodyBytes,
  );
  const redacted = redactExchange(exchange, redactor, { maxChars: policy.maxBodyBytes * 2 });
  const cap = <T extends AttemptRequest | AttemptResponse>(part: T | undefined, originalBytes: number | undefined): T | undefined =>
    part && {
      ...part,
      ...(part.headers !== undefined ? { headers: capHeaders(part.headers) } : {}),
      ...(part.body !== undefined ? { body: capBody(part.body, policy.maxBodyBytes, originalBytes) } : {}),
    };
  const request = cap(redacted.request, bytes.request);
  const response = cap(redacted.response, bytes.response);
  return {
    ...(request ? { request } : {}),
    ...(response ? { response } : {}),
    ...(redacted.error ? { error: redacted.error } : {}),
  };
}

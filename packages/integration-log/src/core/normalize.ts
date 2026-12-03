/**
 * Input validation and the redact-then-cap pass, applied to every attempt
 * before it is handed to any sink.
 */
import { statusError } from './capture';
import type { ResolvedPolicy } from './policy';
import { capBody, capHeaders } from './policy';
import type { Redactor } from './redact';
import { redactExchange } from './redact';
import type { AttemptError, AttemptInput, AttemptRequest, AttemptResponse, CorrelationIds } from './types';
import { ATTEMPT_OUTCOMES } from './types';

export interface MutableCounters {
  received: number;
  recorded: number;
  sampledOut: number;
  dropped: number;
  correlationRejected: number;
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
      !redactor.isSensitiveText(value);
    if (valid) output[kind] = value;
    else counters.correlationRejected += 1;
  }
  return output;
}

export function cappedExchange(
  input: AttemptInput,
  redactor: Redactor,
  policy: ResolvedPolicy,
): { request?: AttemptRequest; response?: AttemptResponse; error?: AttemptError } {
  const error = input.error ?? (input.outcome !== 'ok' && input.response?.status !== undefined
    ? statusError(input.response.status)
    : undefined);
  const redacted = redactExchange({ request: input.request, response: input.response, error }, redactor);
  const cap = <T extends AttemptRequest | AttemptResponse>(part: T | undefined): T | undefined =>
    part && {
      ...part,
      ...(part.headers !== undefined ? { headers: capHeaders(part.headers) } : {}),
      ...(part.body !== undefined ? { body: capBody(part.body, policy.maxBodyBytes) } : {}),
    };
  const request = cap(redacted.request);
  const response = cap(redacted.response);
  return {
    ...(request ? { request } : {}),
    ...(response ? { response } : {}),
    ...(redacted.error ? { error: redacted.error } : {}),
  };
}


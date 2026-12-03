/**
 * Policy — what is kept, for how long, and how big.
 *
 * An integration log that grows without bound becomes the outage it was
 * meant to explain, so every record is bounded on the way in:
 *
 * - SAMPLING keeps every failure, always. Only `ok` attempts are sampled, at
 *   `successSampleRate` (default 1: keep everything — the success window is
 *   only 24 hours). No configuration can sample a failure out.
 * - BODY CAPS apply twice: a body past twice `maxBodyBytes` is cut to its
 *   head BEFORE redaction (so redaction is bounded), and the redacted body
 *   past `maxBodyBytes` is stored as a truncated preview with its real size.
 * - RETENTION is a window per outcome class — successes 24 hours, failures
 *   48 hours by default, overridable per integration. The window is turned
 *   into an `expiresAt` on the record when it is written, so the prune a host
 *   schedules is one indexed delete of rows past `now`.
 */
import type { RedactionRules } from './redact';
import type { AttemptOutcome, HeaderMap } from './types';
import { isFailureOutcome } from './types';

const HOUR_MS = 60 * 60 * 1000;

export const DEFAULT_SUCCESS_RETENTION_MS = 24 * HOUR_MS;
export const DEFAULT_FAILURE_RETENTION_MS = 48 * HOUR_MS;
export const DEFAULT_SUCCESS_SAMPLE_RATE = 1;
export const DEFAULT_MAX_BODY_BYTES = 16 * 1024;
export const DEFAULT_SINK_TIMEOUT_MS = 5_000;
export const DEFAULT_MAX_IN_FLIGHT = 1_000;
const MAX_HEADERS = 64;
const MAX_HEADER_VALUE = 1024;

export interface RetentionWindows {
  readonly successMs: number;
  readonly failureMs: number;
}

export interface IntegrationPolicyOverride {
  readonly retention?: Partial<RetentionWindows>;
  /** 0..1; applies to `ok` attempts only. */
  readonly successSampleRate?: number;
  /**
   * False records metadata only for this integration — method, URL, headers,
   * status, timing, outcome — on EVERY path: `record`, `recordExchange`,
   * `recordInbound`, walks and `wrapFetch`. For bodies that are a person's words.
   */
  readonly captureBodies?: boolean;
  /** Redaction rules ADDED for this integration, on top of the recorder's. */
  readonly redaction?: RedactionRules;
}

/** What a host may configure. Every field has a default. */
export interface IntegrationLogPolicy {
  readonly retention?: Partial<RetentionWindows>;
  /** 0..1; applies to `ok` attempts only. Failures are always kept. */
  readonly successSampleRate?: number;
  /** Per-integration overrides, keyed by the attempt's `integration`. */
  readonly integrations?: Readonly<Record<string, IntegrationPolicyOverride>>;
  /** Default true. False records no body for any integration (metadata only). */
  readonly captureBodies?: boolean;
  /** Cap on one serialized body, in UTF-8 bytes. */
  readonly maxBodyBytes?: number;
  /** How long one sink may take on one record before it is counted as timed out. */
  readonly sinkTimeoutMs?: number;
  /**
   * Records whose fan-out has not settled. Past this, new records are
   * dropped (and counted) rather than queued: a hanging sink must not grow
   * the caller's memory without bound. Successes are refused first: once
   * {@link SUCCESS_SHARE_OF_IN_FLIGHT} of the bound is taken, only failures
   * are still accepted, so a burst of successes never crowds a failure out.
   */
  readonly maxInFlight?: number;
}

/** The share of `maxInFlight` successes may take; the rest is kept for failures. */
export const SUCCESS_SHARE_OF_IN_FLIGHT = 0.8;

export interface ResolvedPolicy {
  readonly retention: RetentionWindows;
  readonly successSampleRate: number;
  readonly integrations: Readonly<Record<string, IntegrationPolicyOverride>>;
  readonly captureBodies: boolean;
  readonly maxBodyBytes: number;
  readonly sinkTimeoutMs: number;
  readonly maxInFlight: number;
}

export class IntegrationLogConfigError extends Error {
  override readonly name = 'IntegrationLogConfigError';
}

function positive(value: number | undefined, fallback: number, field: string): number {
  if (value === undefined) return fallback;
  if (!Number.isFinite(value) || value <= 0) {
    throw new IntegrationLogConfigError(`${field} must be a positive number, got ${String(value)}`);
  }
  return value;
}

function rate(value: number | undefined, fallback: number, field: string): number {
  if (value === undefined) return fallback;
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new IntegrationLogConfigError(`${field} must be between 0 and 1, got ${String(value)}`);
  }
  return value;
}

/**
 * Fill the defaults and refuse a nonsensical configuration. Called once, when
 * the recorder is built — the one place this library throws on purpose.
 */
export function resolvePolicy(policy: IntegrationLogPolicy = {}): ResolvedPolicy {
  for (const [name, override] of Object.entries(policy.integrations ?? {})) {
    positive(override.retention?.successMs, 1, `integrations.${name}.retention.successMs`);
    positive(override.retention?.failureMs, 1, `integrations.${name}.retention.failureMs`);
    rate(override.successSampleRate, 1, `integrations.${name}.successSampleRate`);
  }
  return {
    retention: {
      successMs: positive(policy.retention?.successMs, DEFAULT_SUCCESS_RETENTION_MS, 'retention.successMs'),
      failureMs: positive(policy.retention?.failureMs, DEFAULT_FAILURE_RETENTION_MS, 'retention.failureMs'),
    },
    successSampleRate: rate(policy.successSampleRate, DEFAULT_SUCCESS_SAMPLE_RATE, 'successSampleRate'),
    integrations: { ...(policy.integrations ?? {}) },
    captureBodies: policy.captureBodies !== false,
    maxBodyBytes: Math.floor(positive(policy.maxBodyBytes, DEFAULT_MAX_BODY_BYTES, 'maxBodyBytes')),
    sinkTimeoutMs: positive(policy.sinkTimeoutMs, DEFAULT_SINK_TIMEOUT_MS, 'sinkTimeoutMs'),
    maxInFlight: Math.floor(positive(policy.maxInFlight, DEFAULT_MAX_IN_FLIGHT, 'maxInFlight')),
  };
}

/** The retention window, in ms, for one integration and outcome. */
export function retentionMs(policy: ResolvedPolicy, integration: string, outcome: AttemptOutcome): number {
  const override = policy.integrations[integration]?.retention;
  return isFailureOutcome(outcome)
    ? (override?.failureMs ?? policy.retention.failureMs)
    : (override?.successMs ?? policy.retention.successMs);
}

/**
 * When a record stops being kept: its window counted from when it was
 * RECORDED (`recordedAt`, the recorder's clock), never from the caller's
 * `startedAt` — a start in the future (clock skew, a wrong field) would
 * otherwise dodge every prune, and an old event time would expire at once.
 */
export function expiresAtFor(
  policy: ResolvedPolicy,
  integration: string,
  outcome: AttemptOutcome,
  recordedAt: Date,
): Date {
  return new Date(recordedAt.getTime() + retentionMs(policy, integration, outcome));
}

/** Whether this integration's bodies are recorded. */
export function capturesBodies(policy: ResolvedPolicy, integration: string): boolean {
  return policy.integrations[integration]?.captureBodies ?? policy.captureBodies;
}

/** Whether a stored record is past its window at `now`. Prune deletes exactly these. */
export function isExpired(record: { readonly expiresAt: Date }, now: Date): boolean {
  return record.expiresAt.getTime() <= now.getTime();
}

/**
 * For a store that keeps no `expiresAt` (a host's own table, an external
 * index): records that STARTED before these instants are past the default
 * windows. Per-integration overrides are the caller's to apply.
 */
export function retentionCutoffs(policy: ResolvedPolicy, now: Date): { success: Date; failure: Date } {
  return {
    success: new Date(now.getTime() - policy.retention.successMs),
    failure: new Date(now.getTime() - policy.retention.failureMs),
  };
}

/**
 * Whether to keep an attempt. A failure is ALWAYS kept, whatever the rate:
 * failures are the reason this library exists.
 */
export function shouldKeep(
  policy: ResolvedPolicy,
  integration: string,
  outcome: AttemptOutcome,
  random: () => number,
): boolean {
  if (isFailureOutcome(outcome)) return true;
  const sampleRate = policy.integrations[integration]?.successSampleRate ?? policy.successSampleRate;
  if (sampleRate >= 1) return true;
  if (sampleRate <= 0) return false;
  return random() < sampleRate;
}

function utf8Length(text: string): number {
  return new TextEncoder().encode(text).length;
}

/** A body past the cap, as stored. */
export interface TruncatedBody {
  readonly $truncated: true;
  /** The serialized size before truncation, in UTF-8 bytes. */
  readonly bytes: number;
  readonly preview: string;
}

/** JSON with BigInt as a string; `undefined` when the value cannot be serialized (a cycle). */
function serialize(body: unknown): string | undefined {
  if (typeof body === 'string') return body;
  try {
    return JSON.stringify(body, (_key, value: unknown) => (typeof value === 'bigint' ? String(value) : value));
  } catch {
    return undefined;
  }
}

const TOKEN_CHAR = /[A-Za-z0-9._%+@:/=~-]/;
const MAX_TAIL = 64;

/**
 * Drop a token the truncation cut in half: up to 64 trailing token
 * characters (and the single spaces or dashes between digit groups), so the
 * first twelve digits of a card number cannot survive as an unrecognizable
 * fragment. A longer run is a blob, judged whole by the patterns.
 */
function isTokenPart(text: string, at: number): boolean {
  const char = text[at - 1]!;
  if (TOKEN_CHAR.test(char)) return true;
  return (char === ' ' || char === '-') && /\d/.test(text[at - 2] ?? '') && /\d/.test(text[at] ?? '');
}

function dropCutToken(text: string): string {
  let at = text.length;
  while (at > 0 && text.length - at < MAX_TAIL) {
    if (!isTokenPart(text, at)) return text.slice(0, at);
    at -= 1;
  }
  return at === 0 ? '' : text;
}

/** What redaction gets: the body, or its serialized head when it is far past the cap. */
export interface PrecappedBody {
  readonly body: unknown;
  /** Set when truncated: the real serialized size, in UTF-8 bytes. */
  readonly bytes?: number;
}

/**
 * Bound a body BEFORE it is redacted: past twice the cap, only its head is
 * scanned. Redaction runs on the caller's stack, so its input must be
 * bounded whatever the provider sent.
 */
export function precapBody(body: unknown, maxBytes: number): PrecappedBody {
  if (body === undefined || body === null || body instanceof Uint8Array || body instanceof ArrayBuffer) return { body };
  const limit = maxBytes * 2;
  const serialized = serialize(body);
  if (serialized === undefined || serialized.length <= limit) return { body };
  return { body: dropCutToken(serialized.slice(0, limit)), bytes: utf8Length(serialized) };
}

/** Cap one (already redacted) body at `maxBytes` UTF-8 bytes; `originalBytes` marks one precapped. */
export function capBody(body: unknown, maxBytes: number, originalBytes?: number): unknown {
  if (body === undefined || body === null) return body;
  const serialized = serialize(body) ?? String(body);
  const bytes = utf8Length(serialized);
  if (bytes <= maxBytes && originalBytes === undefined) return body;
  let preview = serialized.slice(0, maxBytes);
  while (preview.length > 0 && utf8Length(preview) > maxBytes) {
    preview = preview.slice(0, Math.floor(preview.length * 0.9));
  }
  const truncated: TruncatedBody = { $truncated: true, bytes: originalBytes ?? bytes, preview };
  return truncated;
}

/** At most 64 headers, each value at most 1 KiB. */
export function capHeaders(headers: HeaderMap | undefined): HeaderMap | undefined {
  if (!headers) return undefined;
  const output: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers).slice(0, MAX_HEADERS)) {
    output[name] = value.length > MAX_HEADER_VALUE ? `${value.slice(0, MAX_HEADER_VALUE)}[truncated]` : value;
  }
  return output;
}

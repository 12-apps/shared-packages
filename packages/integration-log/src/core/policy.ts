/**
 * Policy — what is kept, for how long, and how big.
 *
 * An integration log that grows without bound becomes the outage it was
 * meant to explain, so every record is bounded on the way in:
 *
 * - SAMPLING keeps every failure, always. Only `ok` attempts are sampled, at
 *   `successSampleRate` (default 1: keep everything — the success window is
 *   only 24 hours). No configuration can sample a failure out.
 * - BODY CAPS apply at record time, after redaction: a body larger than
 *   `maxBodyBytes` is stored as a truncated preview with its real size.
 * - RETENTION is a window per outcome class — successes 24 hours, failures
 *   48 hours by default, overridable per integration. The window is turned
 *   into an `expiresAt` on the record when it is written, so the prune a host
 *   schedules is one indexed delete of rows past `now`.
 */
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
}

/** What a host may configure. Every field has a default. */
export interface IntegrationLogPolicy {
  readonly retention?: Partial<RetentionWindows>;
  /** 0..1; applies to `ok` attempts only. Failures are always kept. */
  readonly successSampleRate?: number;
  /** Per-integration overrides, keyed by the attempt's `integration`. */
  readonly integrations?: Readonly<Record<string, IntegrationPolicyOverride>>;
  /** Cap on one serialized body, in UTF-8 bytes. */
  readonly maxBodyBytes?: number;
  /** How long one sink may take on one record before it is counted as timed out. */
  readonly sinkTimeoutMs?: number;
  /**
   * Records whose fan-out has not settled. Past this, new records are
   * dropped (and counted) rather than queued: a hanging sink must not grow
   * the caller's memory without bound.
   */
  readonly maxInFlight?: number;
}

export interface ResolvedPolicy {
  readonly retention: RetentionWindows;
  readonly successSampleRate: number;
  readonly integrations: Readonly<Record<string, IntegrationPolicyOverride>>;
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

/** When a record started at `startedAt` stops being kept. */
export function expiresAtFor(
  policy: ResolvedPolicy,
  integration: string,
  outcome: AttemptOutcome,
  startedAt: Date,
): Date {
  return new Date(startedAt.getTime() + retentionMs(policy, integration, outcome));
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

function serialize(body: unknown): string {
  if (typeof body === 'string') return body;
  try {
    return JSON.stringify(body) ?? String(body);
  } catch {
    return String(body);
  }
}

/** Cap one (already redacted) body at `maxBytes` UTF-8 bytes. */
export function capBody(body: unknown, maxBytes: number): unknown {
  if (body === undefined || body === null) return body;
  const serialized = serialize(body);
  const bytes = utf8Length(serialized);
  if (bytes <= maxBytes) return body;
  let preview = serialized.slice(0, maxBytes);
  while (preview.length > 0 && utf8Length(preview) > maxBytes) {
    preview = preview.slice(0, Math.floor(preview.length * 0.9));
  }
  const truncated: TruncatedBody = { $truncated: true, bytes, preview };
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

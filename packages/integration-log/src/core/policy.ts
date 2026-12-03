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
import { dropCutToken } from './redact-values';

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
  // eslint-disable-next-line no-control-regex -- the ASCII range is the point: one byte per character
  return /[^\x00-\x7f]/.test(text) ? new TextEncoder().encode(text).length : text.length;
}

const MAX_SIZED_NODES = 20_000;

interface SizeWalk {
  readonly ancestors: Set<object>;
  nodes: number;
}

function scalarSize(value: unknown): number {
  if (typeof value === 'string') return utf8Length(value) + 2;
  return value === undefined ? 0 : String(value).length;
}

function entriesOf(value: object): readonly (readonly [string, unknown])[] {
  return Array.isArray(value) ? value.map((entry: unknown) => ['', entry] as const) : Object.entries(value);
}

function containerSize(value: object, walk: SizeWalk): number | undefined {
  if (walk.ancestors.has(value)) return undefined;
  walk.nodes -= 1;
  if (walk.nodes < 0) return 0;
  walk.ancestors.add(value);
  let size = 2;
  for (const [key, item] of entriesOf(value)) {
    const itemSize = sizeOf(item, walk);
    if (itemSize === undefined) return undefined;
    size += itemSize + 1 + (key === '' ? 0 : utf8Length(key) + 3);
  }
  walk.ancestors.delete(value);
  return size;
}

function sizeOf(value: unknown, walk: SizeWalk): number | undefined {
  if (value === null || typeof value !== 'object') return scalarSize(value);
  return value instanceof Date ? 26 : containerSize(value, walk);
}

/**
 * The size of a body as JSON, in UTF-8 bytes, without building the JSON (a
 * 5 MB string field costs one character scan, not a copy). Escapes are not
 * counted, and past 20,000 nodes the rest is not walked: it is the size a
 * truncated body reports, not a checksum. `undefined` for a cycle.
 */
function jsonSize(value: unknown): number | undefined {
  return sizeOf(value, { ancestors: new Set(), nodes: MAX_SIZED_NODES });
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

/** What redaction gets: the body to walk or scan, and its real size when that is past the cap. */
interface PrecappedBody {
  readonly body: unknown;
  /** Set when the body is past twice the cap: the real serialized size, in UTF-8 bytes. */
  readonly bytes?: number;
}

/** A JSON string body up to this size is parsed and redacted by its keys; a larger one is scanned as text. */
const MAX_PARSED_JSON_BODY = 1_048_576;

function parsedJson(text: string): unknown {
  const trimmed = text.trimStart();
  if (text.length > MAX_PARSED_JSON_BODY || !(trimmed.startsWith('{') || trimmed.startsWith('['))) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * Bound a body BEFORE it is redacted, without losing what its keys say.
 * Redaction runs on the caller's stack, so its input must be bounded
 * whatever the provider sent:
 * - an object is NOT cut: the redactor walks it by key under a node and
 *   character budget (`RedactBudget`), so a saved card's id or its holder
 *   keeps its card context however large a sibling field is;
 * - a JSON string past twice the cap is parsed (up to 1 MiB) and walked the same way;
 * - any other string past twice the cap is cut to its head and scanned as text.
 */
export function precapBody(body: unknown, maxBytes: number): PrecappedBody {
  if (body === undefined || body === null || body instanceof Uint8Array || body instanceof ArrayBuffer) return { body };
  const limit = maxBytes * 2;
  if (typeof body !== 'string') {
    const size = jsonSize(body);
    return size === undefined || size <= limit ? { body } : { body, bytes: size };
  }
  if (body.length <= limit) return { body };
  const bytes = utf8Length(body);
  const parsed = parsedJson(body);
  return parsed === undefined ? { body: dropCutToken(body.slice(0, limit)), bytes } : { body: parsed, bytes };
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

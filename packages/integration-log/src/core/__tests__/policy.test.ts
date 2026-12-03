import { describe, expect, it } from 'vitest';

import {
  DEFAULT_FAILURE_RETENTION_MS,
  DEFAULT_SUCCESS_RETENTION_MS,
  IntegrationLogConfigError,
  capBody,
  capHeaders,
  expiresAtFor,
  isExpired,
  resolvePolicy,
  retentionCutoffs,
  retentionMs,
  shouldKeep,
} from '../policy';
import type { AttemptOutcome } from '../types';
import { ATTEMPT_OUTCOMES } from '../types';

const HOUR = 3600_000;
const T0_MS = 1_796_292_000_000; // 2026-12-03T10:00:00.000Z
const T0 = new Date(T0_MS);

describe('defaults: the owner decision', () => {
  it('keeps successes 24 hours and failures 48 hours, at a success sample rate of 1', () => {
    const policy = resolvePolicy();
    expect(DEFAULT_SUCCESS_RETENTION_MS).toBe(24 * HOUR);
    expect(DEFAULT_FAILURE_RETENTION_MS).toBe(48 * HOUR);
    expect(policy.retention).toEqual({ successMs: 24 * HOUR, failureMs: 48 * HOUR });
    expect(policy.successSampleRate).toBe(1);
  });

  it('treats every non-ok outcome as a failure for retention', () => {
    const policy = resolvePolicy();
    expect(retentionMs(policy, 'x', 'ok')).toBe(24 * HOUR);
    for (const outcome of ['failure', 'timeout', 'refused'] as const) {
      expect(retentionMs(policy, 'x', outcome)).toBe(48 * HOUR);
    }
  });

  it('lets one integration override its windows without touching the others', () => {
    const policy = resolvePolicy({ integrations: { chat: { retention: { failureMs: 6 * HOUR } } } });
    expect(retentionMs(policy, 'chat', 'failure')).toBe(6 * HOUR);
    expect(retentionMs(policy, 'chat', 'ok')).toBe(24 * HOUR);
    expect(retentionMs(policy, 'acme-pay', 'failure')).toBe(48 * HOUR);
  });

  it('refuses a nonsensical configuration at construction', () => {
    expect(() => resolvePolicy({ successSampleRate: 1.5 })).toThrow(IntegrationLogConfigError);
    expect(() => resolvePolicy({ retention: { successMs: 0 } })).toThrow(IntegrationLogConfigError);
    expect(() => resolvePolicy({ maxBodyBytes: Number.NaN })).toThrow(IntegrationLogConfigError);
    expect(() => resolvePolicy({ integrations: { x: { successSampleRate: -1 } } })).toThrow(IntegrationLogConfigError);
  });
});

describe('sampling never drops a failure', () => {
  const rates = [0, 0.001, 0.1, 0.5, 0.999, 1];
  const draws = [0, 0.0005, 0.25, 0.5, 0.75, 0.9999];

  it.each(rates)('at a success sample rate of %s, every failure is kept for every draw', (rate) => {
    const policy = resolvePolicy({ successSampleRate: rate, integrations: { other: { successSampleRate: rate } } });
    const failures: AttemptOutcome[] = ATTEMPT_OUTCOMES.filter((outcome) => outcome !== 'ok');
    for (const outcome of failures) {
      for (const draw of draws) {
        expect(shouldKeep(policy, 'acme-pay', outcome, () => draw)).toBe(true);
        expect(shouldKeep(policy, 'other', outcome, () => draw)).toBe(true);
      }
    }
  });

  it('samples successes at the configured rate, per integration when overridden', () => {
    const policy = resolvePolicy({ successSampleRate: 0.25, integrations: { noisy: { successSampleRate: 0 } } });
    expect(shouldKeep(policy, 'acme-pay', 'ok', () => 0.2)).toBe(true);
    expect(shouldKeep(policy, 'acme-pay', 'ok', () => 0.3)).toBe(false);
    expect(shouldKeep(policy, 'noisy', 'ok', () => 0)).toBe(false);
    expect(shouldKeep(resolvePolicy(), 'acme-pay', 'ok', () => 0.9999)).toBe(true);
  });
});

describe('retention arithmetic for the prune', () => {
  const policy = resolvePolicy();

  it('computes expiry from the start time, and a prune removes only records past it', () => {
    const okExpiry = expiresAtFor(policy, 'x', 'ok', T0);
    const failExpiry = expiresAtFor(policy, 'x', 'failure', T0);
    expect(okExpiry).toEqual(new Date(T0_MS + 24 * HOUR));
    expect(failExpiry).toEqual(new Date(T0_MS + 48 * HOUR));

    const at30h = new Date(T0_MS + 30 * HOUR);
    expect(isExpired({ expiresAt: okExpiry }, at30h)).toBe(true);
    expect(isExpired({ expiresAt: failExpiry }, at30h)).toBe(false);
    expect(isExpired({ expiresAt: okExpiry }, new Date(okExpiry.valueOf() - 1))).toBe(false);
    expect(isExpired({ expiresAt: okExpiry }, okExpiry)).toBe(true);
  });

  it('gives start-time cutoffs for a store that keeps no expiry', () => {
    expect(retentionCutoffs(policy, T0)).toEqual({
      success: new Date(T0_MS - 24 * HOUR),
      failure: new Date(T0_MS - 48 * HOUR),
    });
  });
});

describe('body and header caps', () => {
  it('leaves a body under the cap untouched', () => {
    const body = { a: 1 };
    expect(capBody(body, 1024)).toBe(body);
    expect(capBody(undefined, 1)).toBeUndefined();
  });

  it('replaces a body over the cap with a preview within the cap and its real size', () => {
    const capped = capBody('é'.repeat(100), 51) as { $truncated: true; bytes: number; preview: string };
    expect(capped.$truncated).toBe(true);
    expect(capped.bytes).toBe(200);
    expect(new TextEncoder().encode(capped.preview).length).toBeLessThanOrEqual(51);
  });

  it('keeps at most 64 headers of at most 1 KiB each', () => {
    const many: Record<string, string> = {};
    for (let index = 0; index < 100; index += 1) many[`h${index}`] = 'v';
    many.h0 = 'x'.repeat(5000);
    const capped = capHeaders(many)!;
    expect(Object.keys(capped)).toHaveLength(64);
    expect(capped.h0).toHaveLength(1024 + '[truncated]'.length);
  });
});

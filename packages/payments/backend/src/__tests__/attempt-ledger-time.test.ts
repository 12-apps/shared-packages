import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { attemptTimeOf } from '../core/attempt-time';
import type { ChargeAttemptRecord } from '../core/ports';
import { createMemoryAttemptLedger } from '../memory';
import { createPrismaAttemptLedger, type ChargeAttemptDelegate } from '../prisma/attempt-ledger';

/** Both ledgers say when an attempt was recorded (FUT-9790): a later lookup needs it. */

const MERCHANT = { kind: 'TENANT' as const, id: 'store-1' };
const ATTEMPT: ChargeAttemptRecord = {
  merchant: MERCHANT, idempotencyKey: 'key-1', reference: 'ref-1', provider: 'stripe', attemptNo: 1, outcome: 'STOPPED',
};
const T0 = new Date('2026-12-31T12:00:00Z');

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: T0 }));
afterEach(() => { vi.useRealTimers(); });

describe('the time of an attempt', () => {
  it('the memory ledger returns when the attempt was recorded', async () => {
    const ledger = createMemoryAttemptLedger();
    await ledger.record(ATTEMPT);
    vi.setSystemTime(T0.getTime() + 60_000);
    expect(await ledger.listByIdempotencyKey(MERCHANT, 'key-1')).toEqual([{ ...ATTEMPT, createdAt: T0 }]);
  });

  it('the Prisma ledger returns the column the database stamps, and never writes it', async () => {
    type Row = Parameters<ChargeAttemptDelegate['create']>[0]['data'];
    const rows: Row[] = [];
    const ledger = createPrismaAttemptLedger({
      create: async ({ data }) => rows.push(data),
      findMany: async () => rows.map((row) => ({ ...row, createdAt: T0 })),
    });
    await ledger.record(ATTEMPT);
    expect(rows[0]).not.toHaveProperty('createdAt');
    expect(await ledger.listByIdempotencyKey(MERCHANT, 'key-1')).toMatchObject([{ ...ATTEMPT, createdAt: T0 }]);
  });
});

describe('the span of several moments', () => {
  const LATER = new Date(T0.getTime() + 60_000);

  it('goes from the first to the last, in any order and as a date or its text', () => {
    expect(attemptTimeOf([LATER.toISOString(), T0])).toEqual({ attemptedFrom: T0, attemptedUntil: LATER });
  });

  it.each([['none at all', []], ['one missing', [T0, null]], ['one that is no date', [T0, 'yesterday']]])(
    'is unknown with %s',
    (_what, moments) => {
      expect(attemptTimeOf(moments)).toBe('UNKNOWN');
    },
  );
});

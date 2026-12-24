import { describe, expect, it } from 'vitest';

import type { RefundSeriesRow } from '../core/refund-series-store';
import { closeRefundSeries, closeRefundSeriesSql, type RefundSeriesCloseDelegate } from '../index';

/**
 * FUT-8058: a hand act closes every refund of its pedido in one go. Each row is closed only at the version it was read:
 * one that moved fails the act, which its caller rolls back.
 */

const AT = new Date('2026-12-23T12:00:00.000Z');
const EARLIER = '2026-12-22T09:00:00.000Z';

const row = (id: string, over: Partial<RefundSeriesRow> = {}): RefundSeriesRow => ({
  id,
  merchant: { kind: 'TENANT', id: 'c1' },
  provider: 'pagbank',
  providerChargeId: 'CH',
  reference: 'order-1',
  subject: id,
  boundTo: EARLIER,
  amountCents: 1000,
  cause: 'problem.report',
  series: 1,
  attempt: 2,
  nextAt: EARLIER,
  claimedAt: null,
  exhausted: false,
  refusal: 'NOT_YET',
  reported: false,
  settledAt: null,
  settledHow: null,
  version: 4,
  ...over,
});

/** The table as the database holds it: `updateMany` writes only the rows whose id AND version match. */
function table(rows: readonly RefundSeriesRow[]) {
  const stored = new Map(rows.map((each) => [each.id, { ...each } as Record<string, unknown>]));
  let statements = 0;
  const delegate: RefundSeriesCloseDelegate = {
    updateMany: async ({ where, data: { version, ...data } }) => {
      statements += 1;
      const hit = where.OR.filter((key) => stored.get(key.id)?.version === key.version);
      for (const key of hit) stored.set(key.id, { ...stored.get(key.id), ...data, version: key.version + version.increment });
      return { count: hit.length };
    },
  };
  return { delegate, at: (id: string) => stored.get(id), statements: () => statements };
}

describe('closing several series', () => {
  it('closes three live ones in one statement, each version moved by one', async () => {
    const rows = [row('a'), row('b', { version: 7, refusal: null }), row('c', { refusal: 'REFUSED', exhausted: true })];
    const db = table(rows);

    expect(await closeRefundSeries(db.delegate, rows, 'ENDED', AT)).toBe(true);

    expect(db.statements()).toBe(1);
    for (const read of rows) {
      expect(db.at(read.id)).toEqual({ ...read, nextAt: null, claimedAt: null, settledHow: 'ENDED', settledAt: AT, version: read.version + 1 });
    }
  });

  it('fails when one of three moved since it was read', async () => {
    const rows = [row('a'), row('b'), row('c')];
    const db = table([row('a'), row('b', { version: 5 }), row('c')]);

    expect(await closeRefundSeries(db.delegate, rows, 'ENDED', AT)).toBe(false);
    expect(db.at('b')).toMatchObject({ settledAt: null, version: 5 });
  });

  it('fails when the claimed one moved, and says so though the others were written', async () => {
    const rows = [row('a'), row('b', { claimedAt: EARLIER })];
    const db = table([row('a'), row('b', { claimedAt: EARLIER, version: 5 })]);

    expect(await closeRefundSeries(db.delegate, rows, 'ENDED', AT)).toBe(false);
  });

  it('closing over a claim says the answer was lost, and leaves the word of the others', async () => {
    const rows = [row('a', { refusal: 'REFUSED' }), row('b', { claimedAt: EARLIER, refusal: 'REFUSED' })];
    const db = table(rows);

    expect(await closeRefundSeries(db.delegate, rows, 'ADOPTED', AT)).toBe(true);

    expect(db.at('a')).toMatchObject({ refusal: 'REFUSED', settledHow: 'ADOPTED', claimedAt: null });
    expect(db.at('b')).toMatchObject({ refusal: 'UNKNOWN', settledHow: 'ADOPTED', claimedAt: null, settledAt: AT });
  });

  it('keeps the instant of an end already written', async () => {
    const rows = [row('a', { settledAt: EARLIER, settledHow: 'ENDED' }), row('b')];
    const db = table(rows);

    expect(await closeRefundSeries(db.delegate, rows, 'ADOPTED', AT)).toBe(true);

    expect(db.at('a')).toMatchObject({ settledAt: EARLIER, settledHow: 'ADOPTED' });
    expect(db.at('b')).toMatchObject({ settledAt: AT });
  });

  it('asks nothing for no rows', async () => {
    const db = table([]);
    expect(await closeRefundSeries(db.delegate, [], 'ENDED', AT)).toBe(true);
    expect(db.statements()).toBe(0);
  });
});

describe('closing several series inside the statement of a host', () => {
  /** The statement as the database gets it, its values numbered. */
  const rendered = (texts: readonly string[]) => texts.reduce((sql, text, at) => `${sql}$${at}${text}`);
  const SET =
    'UPDATE "payment_refund_retries" SET "next_at" = NULL, "claimed_at" = NULL, ' +
    '"refusal" = CASE WHEN "claimed_at" IS NULL THEN "refusal" ELSE \'UNKNOWN\' END, "version" = "version" + 1, ' +
    '"settled_how" = $1, "settled_at" = COALESCE("settled_at", $2::timestamp(3)), "updated_at" = $3::timestamp(3) ';

  it('names each row at the version it was read', () => {
    const { texts, values } = closeRefundSeriesSql([row('a'), row('b', { version: 7 })], 'ENDED', AT);

    expect(rendered(texts)).toBe(`${SET}WHERE ("id", "version") IN (($4::text, $5::int), ($6::text, $7::int)) RETURNING 1`);
    expect(values).toEqual(['ENDED', AT.toISOString(), AT.toISOString(), 'a', 4, 'b', 7]);
  });

  it('is whole for one row', () => {
    const { texts, values } = closeRefundSeriesSql([row('a')], 'BY_HAND', AT);

    expect(rendered(texts)).toBe(`${SET}WHERE ("id", "version") IN (($4::text, $5::int)) RETURNING 1`);
    expect(values).toEqual(['BY_HAND', AT.toISOString(), AT.toISOString(), 'a', 4]);
  });
});

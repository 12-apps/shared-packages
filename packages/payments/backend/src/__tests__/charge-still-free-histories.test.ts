import { describe, expect, it } from 'vitest';

import { chargeStillFree, refundRowsOfCharge } from '../index';
import { endRefundSeriesFor } from '../core/refund-series-end';
import type { RefundSeriesKey, RefundSeriesRow } from '../core/refund-series-store';
import type { ChargeSnapshot, RefundPart } from '../index';
import { A, answered, B, MIN, part, T0, WHOLE, world } from './refund-part-world';

/**
 * FUT-9338: over many histories of one charge, the figure never promises what the provider would not give.
 * A history moves money at a pretend provider and leaves behind what this package would store: rows, and a
 * snapshot taken at ANY moment of it. The seed is fixed, so a failure is the same failure every time.
 */

const HISTORIES = 4_000;

/** Mulberry32. */
function seeded(seed: number): () => number {
  const at = { state: seed };
  return () => {
    at.state = (at.state + 0x6d2b79f5) | 0;
    const first = Math.imul(at.state ^ (at.state >>> 15), 1 | at.state);
    const mixed = (first + Math.imul(first ^ (first >>> 7), 61 | first)) ^ first;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const money = (amountCents: number) => ({ amountCents, currency: 'BRL' as const });

interface History {
  snapshot: ChargeSnapshot;
  rows: RefundSeriesRow[];
  /** What the provider would still give back, by every refund this package has a trace of. */
  accepts: number;
  story: string;
}

function historyOf(random: () => number): History {
  const pick = (max: number) => Math.floor(random() * max);
  const captured = 2_000 + pick(9_000);
  const readBack = random() < 0.5;
  const rows: RefundSeriesRow[] = [];
  const parts: RefundPart[] = [];
  const log: string[] = [`captured ${captured}`, readBack ? 'reports a total' : 'reports none'];
  /** What left the provider, what of it in its panel, and what of that something stored has shown. */
  const now = { gone: 0, outside: 0, seenOutside: 0 };

  const snapshotNow = (): ChargeSnapshot => {
    const total = readBack ? now.gone : parts.reduce((sum, each) => sum + each.cents, 0);
    return {
      provider: 'pagbank',
      providerChargeId: 'CHAR_1',
      method: 'CARD',
      amount: money(captured),
      status: total === 0 ? 'PAID' : total >= captured ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
      ...(readBack || total > 0 ? { refundedAmount: money(total) } : {}),
      ...(parts.length > 0 ? { refundParts: [...parts] } : {}),
    };
  };
  const land = (cents: number, recorded: boolean) => {
    const real = Math.min(cents, captured - now.gone);
    now.gone += real;
    if (recorded && real > 0) parts.push({ id: `r${parts.length}`, cents: real, state: 'RETURNED', told: true });
    return real;
  };
  const stored = { snapshot: snapshotNow() };

  const steps = pick(7);
  for (let step = 0; step < steps; step += 1) {
    const at = (plus: number) => new Date(T0 + (step * 10 + plus) * MIN).toISOString();
    if (random() < 0.2) {
      // A refund made in the provider's panel; its odd cents never equal a row's.
      const cents = land(1 + 2 * pick(400), !readBack);
      now.outside += cents;
      log.push(`panel ${cents}`);
    } else {
      const whole = random() < 0.15;
      const amountCents = whole ? null : 2 * (50 + pick(900));
      const how = ['WAITS', 'REFUSED', 'REFUNDED', 'TELLING', 'LOST_LANDED', 'LOST', 'ENDED', 'ENDED_LANDED', 'BY_HAND'][pick(9)]!;
      const sent = !['WAITS', 'BY_HAND'].includes(how);
      // A read-back provider's total is read just before a part is sent.
      const baseline = readBack && sent && !whole ? { refundedBeforeCents: now.gone, refundedBeforeAt: at(0) } : {};
      if (baseline.refundedBeforeAt) now.seenOutside = now.outside;
      const lands = ['REFUNDED', 'TELLING', 'LOST_LANDED', 'ENDED_LANDED'].includes(how);
      const asked = whole ? captured - now.gone : amountCents!;
      // The provider refuses more than it holds.
      if (lands && asked > captured - now.gone) continue;
      if (lands) land(asked, !readBack && random() < 0.5);
      const settled = { REFUNDED: 'REFUNDED', TELLING: 'REFUNDED', ENDED: 'ENDED', ENDED_LANDED: 'ENDED', BY_HAND: 'BY_HAND' }[how] as RefundSeriesRow['settledHow'];
      rows.push({
        ...part(`s${step}`, amountCents),
        cause: null,
        amountCents,
        id: `s${step}`,
        version: 1,
        series: 1,
        attempt: sent ? 1 : 0,
        nextAt: how === 'WAITS' || how === 'TELLING' ? at(1) : null,
        claimedAt: null,
        exhausted: how === 'REFUSED' || how.startsWith('LOST'),
        refusal: how === 'REFUSED' ? 'REFUSED' : how.startsWith('LOST') || how.startsWith('ENDED') ? 'UNKNOWN' : null,
        reported: false,
        settledAt: settled ? at(2) : null,
        settledHow: settled ?? null,
        lastSentCents: sent && !whole ? asked : null,
        ...baseline,
      });
      log.push(`${how} ${amountCents ?? 'whole'}`);
    }
    if (random() < 0.4) {
      stored.snapshot = snapshotNow();
      now.seenOutside = now.outside;
      log.push('snapshot');
    }
  }
  // Money moved in the panel since the last trace of it is nowhere in what is stored: no figure can know it.
  return { snapshot: stored.snapshot, rows, accepts: captured - now.gone + (now.outside - now.seenOutside), story: log.join(', ') };
}

describe('chargeStillFree over generated histories', () => {
  it('returned + on the way + free never exceeds captured, and free never exceeds what the provider would accept', () => {
    const random = seeded(9_338);
    const seen = { free: 0, unknown: 0, known: 0 };
    for (let index = 0; index < HISTORIES; index += 1) {
      const { snapshot, rows, accepts, story } = historyOf(random);
      const answer = chargeStillFree(snapshot, rows);
      const why = `history ${index}: ${story} -> ${JSON.stringify(answer)}`;
      expect(answer.returnedCents + answer.onTheWayCents + answer.freeCents, why).toBeLessThanOrEqual(answer.capturedCents);
      expect(Math.min(answer.returnedCents, answer.onTheWayCents, answer.freeCents), why).toBeGreaterThanOrEqual(0);
      expect(answer.freeCents, why).toBeLessThanOrEqual(accepts);
      seen.free += answer.freeCents > 0 ? 1 : 0;
      seen[answer.unknown ? 'unknown' : 'known'] += 1;
    }
    // The histories reach every kind of answer, or the bound above proves little.
    expect(Math.min(seen.free, seen.unknown, seen.known)).toBeGreaterThan(HISTORIES / 10);
  });
});

type World = ReturnType<typeof world>;
const CHARGED = 11_050;
const ENGINE_HISTORIES = 1_500;

/** The world's provider, as it is now or as it was before any refund. */
const chargeAt = (back: number, readBack: boolean): ChargeSnapshot => ({
  provider: 'pagbank',
  providerChargeId: 'CHAR_1',
  method: 'CARD',
  amount: money(CHARGED),
  status: back === 0 ? 'PAID' : back >= CHARGED ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
  ...(readBack || back > 0 ? { refundedAmount: money(Math.min(back, CHARGED)) } : {}),
});

/** From here on only a snapshot newer than the asks can tell all that left: a part's row counts the asks of one claim once. */
const PART_STALLED = 'a send of a part stalls';

/** One step of a history: this package's own code writes every row, whatever is cut short. */
function stepsOf(w: World, random: () => number, log: string[]) {
  const pick = <T>(from: readonly T[]): T => from[Math.floor(random() * from.length)]!;
  const key = (): RefundSeriesKey => pick([WHOLE, WHOLE, A, B]);
  const undo = (of: RefundSeriesKey) => (random() < 0.5 ? w.retrier.end(of) : endRefundSeriesFor(w.store, of, new Date(w.clock.at)));
  const say = async (what: string, run: () => Promise<unknown>) => {
    log.push(what);
    // A process that dies takes its step with it, never the history.
    await run().catch((error: Error) => log.push(`died: ${error.message}`));
  };
  /** What others do while a send is on the wire: undo it, ask again under this claim or another, undo that. */
  const within = (of: RefundSeriesKey): [string, () => Promise<unknown>][] => {
    const again = random() < 0.5 ? of : { ...of, boundTo: 'asked-again' };
    const all: [string, () => Promise<unknown>][] = [['undo', () => undo(of)], [`press as ${again.boundTo}`, () => w.retrier.press(again)], ['undo again', () => undo(again)]];
    return all.slice(0, 2 + Math.floor(random() * 2));
  };
  const inTurn = async (run: [string, () => Promise<unknown>][]) => {
    for (const [what, act] of run) await act().catch((error: Error) => log.push(`${what} died: ${error.message}`));
  };
  /** A send stalls past its claim, and the sweep asks again. */
  const stall = async () => {
    const parts = await Promise.all([A, B].map((of) => w.row(of)));
    if (parts.some((row) => row?.claimedAt)) log.push(PART_STALLED);
    await w.sweepFor(4);
  };
  const steps: (() => Promise<unknown>)[] = [
    () => { const of = key(); return say(`open ${of.subject}`, () => w.retrier.openDue(of)); },
    () => { const of = key(); return say(`press ${of.subject}`, () => w.retrier.press(of)); },
    () => { const of = key(); return say(`undo ${of.subject}`, () => undo(of)); },
    () => say('sweep', () => w.sweepFor(1 + Math.floor(random() * 6))),
    () => say('sweep', () => w.sweepFor(1 + Math.floor(random() * 6))),
    async () => { const of = key(); log.push(`the next send is undone (${of.subject})`); w.before('refund', 1, () => undo(of)); },
    async () => { const of = key(); const run = within(of); log.push(`inside the next send, ${of.subject}: ${run.map(([what]) => what).join(', ')}`); w.before('refund', 1, () => inTurn(run)); },
    async () => { log.push('the next send stalls while the sweep runs'); w.before('refund', 1, () => inTurn([['the sweep', stall]])); },
    async () => { log.push('the next return is not written'); w.host.refunded.mockRejectedValueOnce(new Error('the process died')); },
    async () => { log.push('the next read fails'); w.provider.reads.push(answered(503)); },
  ];
  return () => pick(steps)();
}

async function engineHistory(random: () => number) {
  const readBack = random() < 0.5;
  const w = world({ kept: random() < 0.5 ? 'memory' : 'prisma', readBack });
  const replies = ['OK', 'NOT_YET', 'NOT_YET', 'REFUSED', 'DOWN', 'LOST', 'FAILED'] as const;
  w.provider.script = Array.from({ length: 12 }, () => replies[Math.floor(random() * replies.length)]!);
  const log = [readBack ? 'reports a total' : 'reports none', w.provider.script.join(' ')];
  const step = stepsOf(w, random, log);
  for (let made = 0; made < 9; made += 1) await step();
  return { w, readBack, partStalled: log.includes(PART_STALLED), story: log.join(', ') };
}

/** A whole refund an undo ended after its first attempt, whose money left: what nothing but the undo itself can tell. */
const goneBehindAnUndo = (rows: readonly RefundSeriesRow[], back: number): boolean =>
  rows.some((row) => row.amountCents === null && row.settledHow === 'ENDED' && row.attempt > 1) && back >= CHARGED;

describe('chargeStillFree over histories this package wrote itself', () => {
  it('free never exceeds what the provider still holds, whatever was undone, cut short or left with no answer', async () => {
    const random = seeded(9_338);
    const seen = { free: 0, unknown: 0, undone: 0 };
    const tooMuch: string[] = [];
    for (let index = 0; index < ENGINE_HISTORIES; index += 1) {
      const { w, readBack, partStalled, story } = await engineHistory(random);
      const rows = await refundRowsOfCharge(w.store, WHOLE);
      const holds = Math.max(0, CHARGED - w.provider.back);
      const answers = (partStalled ? [w.provider.back] : [0, w.provider.back]).map((back) => chargeStillFree(chargeAt(back, readBack), rows));
      const why = `history ${index}: ${story} -> ${JSON.stringify(answers)}`;
      if (Math.max(...answers.map((answer) => answer.freeCents)) > holds) tooMuch.push(why);
      seen.free += answers[0]!.freeCents > 0 ? 1 : 0;
      seen.unknown += answers[0]!.unknown ? 1 : 0;
      seen.undone += goneBehindAnUndo(rows, w.provider.back) ? 1 : 0;
    }
    expect(tooMuch).toEqual([]);
    expect(Math.min(seen.free, seen.unknown)).toBeGreaterThan(ENGINE_HISTORIES / 10);
    expect(seen.undone).toBeGreaterThan(5);
  });
});

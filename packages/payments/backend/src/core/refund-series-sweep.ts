import type { SeriesContext } from './refund-series-attempt';
import { runRow } from './refund-series-steps';
import type { RefundSeriesRow } from './refund-series-store';
import { runUntold, untold } from './refund-series-told';

/**
 * One tick of the store refund retrier (FUT-4740). Two kinds of row come due: a refund still owed, whose attempt
 * is run, and a paid whole charge whose host may have to be told (FUT-8466). Every paid whole refund is one of the
 * second for a moment, so each kind has its own limit and neither waits for the other (FUT-9549).
 */

/**
 * Attempts per tick. Each is bounded by ONE deadline (90 s) shared by its consult and its cancel, so two fit inside
 * the sweep's 5-minute lease with room to spare (FUT-4740 review B1); the next tick takes the rest.
 */
const SWEEP_BATCH = 2;
/** Hosts told per tick. Most rows were recorded by their host and cost no provider call. */
const TELL_BATCH = 20;
/**
 * No telling starts later than this into the tick. One may read the charge under an attempt's deadline (90 s), so
 * they end before two attempts do, and the tick is no longer than its attempts.
 */
const TELL_STARTS_MS = 60_000;

const owedOnly = (rows: readonly RefundSeriesRow[]) => rows.filter((row) => !untold(row));

/**
 * What the tick runs, in one read while all that is due fits a page, as it nearly always does. In a full page one
 * kind may hide the other: attempts it is short of are read apart, and so are the newest rows to tell. Those take
 * half the places at least, for a row whose host throws at each tick is due again at once, before every newer one.
 */
async function dueNow(ctx: SeriesContext, limit: number): Promise<{ owed: RefundSeriesRow[]; toTell: RefundSeriesRow[] }> {
  const now = ctx.clock();
  const page = await ctx.store.due(now, limit + TELL_BATCH);
  const owed = owedOnly(page);
  const oldest = page.filter(untold);
  if (page.length < limit + TELL_BATCH) return { owed: owed.slice(0, limit), toTell: oldest };

  const first = oldest.slice(0, TELL_BATCH / 2);
  const taken = new Set(first.map((row) => row.id));
  const newest = (await ctx.store.due(now, TELL_BATCH, 'UNTOLD')).filter((row) => untold(row) && !taken.has(row.id));
  return {
    owed: (owed.length < limit ? owedOnly(await ctx.store.due(now, limit, 'OWED')) : owed).slice(0, limit),
    toTell: [...first, ...newest].slice(0, TELL_BATCH),
  };
}

/** Tell each host in turn. One that throws has its row given back and holds back no other. */
async function tellAll(ctx: SeriesContext, rows: readonly RefundSeriesRow[], failed: (error: unknown) => void): Promise<void> {
  const end = ctx.clock().getTime() + TELL_STARTS_MS;
  for (const row of rows) {
    if (ctx.clock().getTime() >= end) break;
    await runUntold(ctx, row).catch(failed);
  }
}

async function attemptAll(ctx: SeriesContext, rows: readonly RefundSeriesRow[]): Promise<void> {
  for (const row of rows) await runRow(ctx, row);
}

/**
 * The sweep: at most `limit` attempts that are due, and beside them the hosts to tell. Answers how many rows were
 * looked at. What was thrown is thrown once both are over: the error itself, or all of them in an `AggregateError`.
 */
export async function runDue(ctx: SeriesContext, limit = SWEEP_BATCH): Promise<number> {
  const { owed, toTell } = await dueNow(ctx, limit);
  const errors: unknown[] = [];
  const failed = (error: unknown) => void errors.push(error);
  await Promise.all([attemptAll(ctx, owed).catch(failed), tellAll(ctx, toTell, failed)]);
  if (errors.length > 1) throw new AggregateError(errors, `${errors.length} refunds failed in one sweep`);
  if (errors.length === 1) throw errors[0];
  return owed.length + toTell.length;
}

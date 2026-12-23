import { claimHeld, REFUND_CLAIM_TTL_MS } from './refund-retry';
import type { RefundRetryStore, RefundSeriesKey, RefundSeriesRow } from './refund-series-store';

/**
 * A PART refund read back before it is asked again (FUT-4951). A part's money
 * cannot be proven back by the charge's status, which stays PAID or
 * PARTIALLY_REFUNDED either way, so an adapter that declares `refundReadBack`
 * reports the charge's cumulative refunded total and the series keeps the total
 * read just before its first send as a baseline. What grew since, less what a
 * sibling part of the same charge took back meanwhile, is this part's.
 */

/** The series' own fields this module reads. */
type PartRow = Pick<RefundSeriesRow, 'id' | 'providerChargeId' | 'amountCents' | 'refundedBeforeCents' | 'refundedBeforeAt'>;

/** A baseline's instant in ms; NaN when there is none. */
const baselineMs = (row: Pick<RefundSeriesRow, 'refundedBeforeAt'>): number => (row.refundedBeforeAt ? Date.parse(row.refundedBeforeAt) : Number.NaN);

/** A part series: one with an amount. */
export const isPart = (row: Pick<RefundSeriesRow, 'amountCents'>): boolean => row.amountCents !== null;

/** The baseline read before the part's first send; null while nothing was sent with one. */
export const baselineOf = (row: Pick<RefundSeriesRow, 'refundedBeforeCents'>): number | null => row.refundedBeforeCents ?? null;

/** A series that may have moved money nobody has proven yet: a baseline is set, and it is neither settled nor out of attempts. */
export const inDoubt = (row: RefundSeriesRow): boolean => row.settledAt === null && baselineOf(row) !== null && !row.exhausted;

/** Doubts are taken oldest baseline first, the id breaking a tie. */
const olderDoubt = (a: RefundSeriesRow, b: RefundSeriesRow): boolean => {
  const at = Date.parse(a.refundedBeforeAt ?? '');
  const bt = Date.parse(b.refundedBeforeAt ?? '');
  return at !== bt ? at < bt : a.id < b.id;
};

/**
 * Does `other` hold `row` back (one doubt per charge)? While its attempt holds its claim, always.
 * While it is in doubt, every row waits but an older doubt, so of two doubts on one charge the older
 * always goes first and the two can never wait for each other. A row that ran out is no doubt of its
 * own: pressed again, it waits for any (FUT-5306). `row` null: nothing is stored of the part yet.
 */
function holdsBack(row: RefundSeriesRow | null, other: RefundSeriesRow, now: Date): boolean {
  if (other.settledAt !== null) return false;
  return claimHeld(other, now) || doubtBefore(row, other);
}

/** `other` is in doubt, and `row` is not an older doubt itself. */
const doubtBefore = (row: RefundSeriesRow | null, other: RefundSeriesRow): boolean =>
  inDoubt(other) && !(row !== null && inDoubt(row) && olderDoubt(row, other));

/** The other series kept for the same charge (one read, over the reference's index). */
export async function siblingsOf(store: RefundRetryStore, row: Pick<RefundSeriesKey, 'merchant' | 'reference' | 'providerChargeId' | 'subject'>): Promise<RefundSeriesRow[]> {
  const rows = await store.findByReference(row.merchant, row.reference);
  return rows.filter((other) => other.providerChargeId === row.providerChargeId && other.subject !== row.subject);
}

/** The siblings that hold `row` back now; none: it may go. */
export const blockersOf = (row: RefundSeriesRow | null, siblings: readonly RefundSeriesRow[], now: Date): RefundSeriesRow[] =>
  siblings.filter((other) => holdsBack(row, other, now));

/** The least a held-back part waits, so it never keeps the sweep's oldest slots tick after tick. */
const DEFER_MIN_MS = 30_000;

/**
 * When a held-back part is due again: just after the earliest moment one of its blockers can resolve
 * (its next attempt, or the end of the claim it holds), and never sooner than {@link DEFER_MIN_MS}.
 */
export function deferredUntil(blockers: readonly RefundSeriesRow[], now: Date): string {
  const resolves = blockers.map((other) =>
    claimHeld(other, now) ? Date.parse(other.claimedAt!) + REFUND_CLAIM_TTL_MS : Date.parse(other.nextAt ?? ''),
  );
  const earliest = Math.min(...resolves.filter((ms) => !Number.isNaN(ms)));
  return new Date(Math.max(now.getTime() + DEFER_MIN_MS, Number.isFinite(earliest) ? earliest + 1_000 : 0)).toISOString();
}

/** A sibling settled as money back after this part's baseline was read. */
const settledSince = (other: RefundSeriesRow, since: number, how: 'REFUNDED' | 'ADOPTED'): boolean =>
  other.settledHow === how && other.settledAt !== null && Date.parse(other.settledAt) > since;

/**
 * What sibling parts took back after this part's baseline was read: theirs, not this part's.
 * - A sibling settled REFUNDED since: its settling send landed after the baseline (it held this part
 *   back while it ran), so what that send asked counts, whatever the sibling's own baseline.
 * - A sibling ADOPTED since counts only when its own first send came after this baseline, since then
 *   none of its money can be inside it. One adopted with an older baseline is {@link ambiguousSince}.
 */
function siblingsSince(row: PartRow, siblings: readonly RefundSeriesRow[]): number {
  const since = baselineMs(row);
  if (Number.isNaN(since)) return 0;
  const refunded = siblings.filter((other) => settledSince(other, since, 'REFUNDED'));
  const adopted = siblings.filter((other) => settledSince(other, since, 'ADOPTED') && baselineMs(other) >= since);
  return (
    refunded.reduce((sum, other) => sum + (other.lastSentCents ?? other.amountCents ?? 0), 0) +
    adopted.reduce((sum, other) => sum + (other.amountCents ?? 0), 0)
  );
}

/**
 * A sibling ADOPTED since this baseline whose own baseline is older (or absent): its money may have
 * landed before this baseline (inside it) or after (not this part's), and nothing tells which. The
 * part is then neither adopted nor sent: it goes pending, so a person decides.
 */
function ambiguousSince(row: PartRow, siblings: readonly RefundSeriesRow[]): boolean {
  const since = baselineMs(row);
  if (Number.isNaN(since)) return false;
  return siblings.some((other) => settledSince(other, since, 'ADOPTED') && !(baselineMs(other) >= since));
}

/**
 * What is still owed through a part with a baseline, given the charge's
 * refunded total now: `asked − (now − before − siblings since)`, never more
 * than asked. Zero or less means the part is back (adopted, nothing sent).
 * A refund someone else made meanwhile (the owner, in the provider's panel)
 * counts as the part's: the buyer can only end up short, never paid twice.
 */
function owedCents(row: PartRow, refundedNow: number, siblings: readonly RefundSeriesRow[]): number {
  const asked = row.amountCents ?? 0;
  const grown = refundedNow - (baselineOf(row) ?? refundedNow) - siblingsSince(row, siblings);
  return Math.min(asked, asked - grown);
}

const NO_BASELINE = { refundedBeforeCents: null, refundedBeforeAt: null };

/** What an attempt knew before its claim: the siblings of its first check, and its own row (null: none for this claim). */
export interface PartTurn {
  siblings: readonly RefundSeriesRow[];
  before: RefundSeriesRow | null;
}

/** A sibling written since the first check that settled or ran out: what was read may miss its money. */
function movedSince(turn: PartTurn, other: RefundSeriesRow): boolean {
  if (turn.siblings.some((known) => known.id === other.id && known.version === other.version)) return false;
  return other.settledAt !== null || other.exhausted;
}

/**
 * The siblings that crossed a claimed attempt (FUT-5306): in doubt now, or moved since its first
 * check. One that only holds a claim does not count: it has written no baseline, so it will read
 * this part's when it looks. The part is judged by its row BEFORE the claim, which the attempt moves.
 */
export const fencedOff = (turn: PartTurn, siblings: readonly RefundSeriesRow[]): RefundSeriesRow[] =>
  siblings.filter((other) => doubtBefore(turn.before, other) || movedSince(turn, other));

/**
 * The row of an attempt given back: its number is not spent. Two parts that crossed are both given
 * back, so each waits one step more per blocker with a smaller id: they never fall due together.
 * - A part already in doubt stays so, on the baseline it had.
 * - One that never asked, or whose money `nothingLanded` proves out, waits with no baseline.
 * - One pressed after it ran out, with nothing proven, is pending as before the press.
 */
export function deferredPart(claimed: RefundSeriesRow, blockers: readonly RefundSeriesRow[], turn: PartTurn, nothingLanded: boolean, now: Date): RefundSeriesRow {
  const { before } = turn;
  const steps = blockers.filter((other) => other.id < claimed.id).length;
  const nextAt = new Date(Date.parse(deferredUntil(blockers, now)) + steps * DEFER_MIN_MS).toISOString();
  const waiting = { ...claimed, attempt: claimed.attempt - 1, claimedAt: null, exhausted: false, nextAt };
  if (before === null || baselineOf(before) === null) {
    return { ...waiting, ...NO_BASELINE, refusal: nothingLanded ? null : claimed.refusal };
  }
  const kept = { refundedBeforeCents: before.refundedBeforeCents, refundedBeforeAt: before.refundedBeforeAt };
  if (inDoubt(before)) return { ...waiting, ...kept };
  if (nothingLanded) return { ...waiting, ...NO_BASELINE, refusal: null };
  return { ...before, version: claimed.version, settledAt: null, settledHow: null, exhausted: true, nextAt: null, claimedAt: null };
}

/** What siblings proven back account for in the charge's refunded total; one pending, unknown or settled by hand accounts for nothing. */
const explainedCents = (siblings: readonly RefundSeriesRow[]): number =>
  siblings
    .filter((other) => other.settledHow === 'REFUNDED' || other.settledHow === 'ADOPTED')
    .reduce((sum, other) => sum + (other.amountCents ?? 0), 0);

/**
 * The most that siblings out of attempts, asked since this part's baseline and never proven, may have
 * taken of what grew: theirs or this part's, nothing tells. What was there at their baseline is not theirs.
 */
function unprovenCents(row: PartRow, refundedNow: number, siblings: readonly RefundSeriesRow[]): number {
  return siblings
    .filter((other) => other.settledAt === null && other.exhausted && baselineMs(other) >= baselineMs(row))
    .reduce((sum, other) => sum + Math.max(0, Math.min(other.amountCents ?? 0, refundedNow - (baselineOf(other) ?? 0))), 0);
}

/** What the part still owes given the total read now, or why only a person can tell. */
export function weighPart(row: RefundSeriesRow, refundedNow: number, siblings: readonly RefundSeriesRow[]): number | string {
  const asked = row.amountCents ?? 0;
  if (baselineOf(row) === null) {
    // It may have been asked with nothing kept of it: only a total its siblings explain exactly proves it did not leave.
    const unproven = row.refusal === 'UNKNOWN' && refundedNow !== explainedCents(siblings);
    return unproven ? 'the refunded total of the charge is not the sum of its settled parts' : asked;
  }
  // A sibling adopted since, whose money may have landed before or after this baseline.
  if (ambiguousSince(row, siblings)) return 'a sibling refund adopted since the baseline';
  const owed = owedCents(row, refundedNow, siblings);
  const atMost = owedCents(row, refundedNow - unprovenCents(row, refundedNow, siblings), siblings);
  if (atMost > 0 && atMost !== owed) return 'a sibling refund asked since the baseline is not proven';
  return owed;
}

/** A series re-opened for ANOTHER claim starts with no baseline; the same claim keeps its own. */
export const baselineFor = (stored: RefundSeriesRow, key: Pick<RefundSeriesKey, 'boundTo'>) =>
  stored.boundTo === key.boundTo || baselineOf(stored) === null ? {} : NO_BASELINE;

/** A part read back whose figure proves nothing is owed any more: adopted by a CLOSE (a dead claimant's last attempt). */
export function provenBack(row: RefundSeriesRow, readBack: number | null, siblings: readonly RefundSeriesRow[]): boolean {
  if (readBack === null || !isPart(row) || baselineOf(row) === null) return false;
  const owed = weighPart(row, readBack, siblings);
  return typeof owed === 'number' && owed <= 0;
}

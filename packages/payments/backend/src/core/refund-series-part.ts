import { claimHeld, REFUND_CLAIM_TTL_MS, type RefundRefusal } from './refund-retry';
import { keepsAnAsk, keptMark, overMark, remembersAnAsk } from './refund-series-open-asks';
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
export const baselineMs = (row: Pick<RefundSeriesRow, 'refundedBeforeAt'>): number => (row.refundedBeforeAt ? Date.parse(row.refundedBeforeAt) : Number.NaN);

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

/**
 * Every series kept for one charge UNDER ONE REFERENCE, settled or not: ONE read, over the reference's index. A charge
 * refunded under two references has rows this does not answer, with no sign of it: the caller reads each reference
 * and joins them. On a host's own transaction, give it the store made of that transaction's delegate.
 */
export async function refundRowsOfCharge(
  store: Pick<RefundRetryStore, 'findByReference'>,
  charge: Pick<RefundSeriesKey, 'merchant' | 'reference' | 'providerChargeId'>,
): Promise<RefundSeriesRow[]> {
  const rows = await store.findByReference(charge.merchant, charge.reference);
  return rows.filter((row) => row.providerChargeId === charge.providerChargeId);
}

/** The other series kept for the same charge. */
export async function siblingsOf(store: RefundRetryStore, row: Pick<RefundSeriesKey, 'merchant' | 'reference' | 'providerChargeId' | 'subject'>): Promise<RefundSeriesRow[]> {
  return (await refundRowsOfCharge(store, row)).filter((other) => other.subject !== row.subject);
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
    refunded.reduce((sum, other) => sum + (markedCents(other) ?? other.amountCents ?? 0), 0) +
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
  return Math.min(asked, asked - grownCents(row, refundedNow, siblings));
}

/** What the refunded total grew by since a part's baseline, less what its siblings took back meanwhile. */
const grownCents = (row: PartRow, refundedNow: number, siblings: readonly RefundSeriesRow[]): number =>
  refundedNow - (baselineOf(row) ?? refundedNow) - siblingsSince(row, siblings);

/**
 * The instant to stamp on what is read or settled now: this process's clock, or later when a sibling
 * carries a later one, for each process has a clock of its own (FUT-5306). A sibling settled before a
 * read is never dated after it, and a baseline a sibling wrote before a send never after its settling.
 */
export function instantAfter(now: Date, siblings: readonly RefundSeriesRow[]): string {
  const known = siblings.flatMap((other) => [Date.parse(other.settledAt ?? ''), baselineMs(other) + 1]);
  return new Date(Math.max(now.getTime(), ...known.filter((ms) => !Number.isNaN(ms)))).toISOString();
}

/** `lastSentCents` of a part no send was made through for its claim. */
export const NEVER_SENT = 0;

/** A part that came back, over an older ask that may still land beside it. */
export const openBesideBack = (row: RefundSeriesRow): boolean => isPart(row) && moneyBack(row) && remembersAnAsk(row);

/** What the last send of the row asked; null when the row marks no send. */
const markedCents = (row: RefundSeriesRow): number | null => ((row.lastSentCents ?? NEVER_SENT) > NEVER_SENT ? row.lastSentCents! : null);

export const NO_BASELINE = { refundedBeforeCents: null, refundedBeforeAt: null };

/**
 * What an attempt knew before its claim: the siblings of its first check, its own row (null: none for
 * this claim), and the row stored of the part whatever its claim.
 */
export interface PartTurn {
  siblings: readonly RefundSeriesRow[];
  before: RefundSeriesRow | null;
  stored: RefundSeriesRow | null;
}

/** Settled as money back: the last ask of the row is answered, and its money accounted for. */
export const moneyBack = (row: RefundSeriesRow): boolean => row.settledHow === 'REFUNDED' || row.settledHow === 'ADOPTED';

/** An ask of the row has no answer: this series' own, or one of a series before it. Its money may have moved. */
export const asksStillOpen = (row: RefundSeriesRow): boolean => !moneyBack(row) && (row.refusal === 'UNKNOWN' || remembersAnAsk(row));

/** The row stored of a part has an ask with no answer yet; none stored has none. */
export const partStillOpen = (stored: RefundSeriesRow | null): boolean => stored !== null && asksStillOpen(stored);

/**
 * What a row still says of its last ask once its claim is cleared with no answer written. A whole refund keeps the
 * answer before while it is claimed (`markedClaim`), so the claim alone says that a send may have started: whoever
 * clears it, live or dead, leaves UNKNOWN (FUT-9338). A part says it by the mark written before its send.
 */
export const unclaimedRefusal = (row: RefundSeriesRow): RefundRefusal | null => (!isPart(row) && row.claimedAt !== null ? 'UNKNOWN' : row.refusal);

/** The part was asked with nothing to read it back by, and no answer came: never sent blind again, whatever the claim. */
export const sentUnanswered = (stored: RefundSeriesRow | null): boolean =>
  stored !== null && isPart(stored) && baselineOf(stored) === null && stored.exhausted && stored.refusal === 'UNKNOWN' && stored.lastSentCents !== NEVER_SENT && !moneyBack(stored);

/** The provider answered the last ask of the row, "no" or "not yet"; a release that marked no send cannot say so. */
const answeredNo = (row: RefundSeriesRow): boolean => markedCents(row) !== null && row.refusal !== 'UNKNOWN';

/**
 * The row with the baseline of a part's ask made under ANOTHER claim, which no attempt has compared yet;
 * null when nothing of it is open: its money is back, or the provider answered it.
 */
export function askedBefore({ stored, before }: Pick<PartTurn, 'stored' | 'before'>): RefundSeriesRow | null {
  if (stored === null || baselineOf(stored) === null || moneyBack(stored) || answeredNo(stored)) return null;
  return before === null || keepsAnAsk(stored) ? stored : null;
}

/** What a part's stored row, of any claim, says of its last ask; `none` when nothing is stored. */
export function lastAnswer(stored: RefundSeriesRow | null, none: RefundRefusal | null): RefundRefusal | null {
  if (stored === null) return none;
  return moneyBack(stored) ? null : stored.refusal;
}

/**
 * `now` is still the settling `known` was: its money was back before the first check, and all that was written since
 * is that its host was told (FUT-8466). Money back under one claim is never started over: only another claim does that.
 */
const sameMoneyBack = (known: RefundSeriesRow, now: RefundSeriesRow): boolean =>
  moneyBack(now) && known.settledHow === now.settledHow && known.settledAt === now.settledAt && known.boundTo === now.boundTo;

/** A sibling written since the first check that settled or ran out: what was read may miss its money. */
function movedSince(turn: PartTurn, other: RefundSeriesRow): boolean {
  if (turn.siblings.some((known) => known.id === other.id && (known.version === other.version || sameMoneyBack(known, other)))) return false;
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
  const earlier = askedBefore(turn);
  if (earlier && !nothingLanded) return heldRow(claimed, earlier);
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

/**
 * A part whose ask under another claim nobody has compared yet, given back to a sibling: pending, for a
 * person, with all that is known of that ask. The next press compares it.
 */
const heldRow = (claimed: RefundSeriesRow, earlier: RefundSeriesRow): RefundSeriesRow => ({
  ...claimed,
  attempt: claimed.attempt - 1,
  refusal: earlier.refusal,
  refundedBeforeCents: earlier.refundedBeforeCents,
  refundedBeforeAt: earlier.refundedBeforeAt,
  exhausted: true,
  nextAt: null,
  claimedAt: null,
});

/** What siblings proven back account for in the charge's refunded total; one pending, unknown or settled by hand accounts for nothing. */
export const explainedCents = (siblings: readonly RefundSeriesRow[]): number =>
  siblings
    .filter(moneyBack)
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

/** Why a part with no baseline may have left already; null when the total proves it did not. */
function maybeLeft(row: RefundSeriesRow, refundedNow: number, siblings: readonly RefundSeriesRow[]): string | null {
  if (row.refusal !== 'UNKNOWN') return null;
  // It may have been asked with nothing kept of it: only a total its siblings explain exactly proves it did not leave.
  return refundedNow === explainedCents(siblings) ? null : 'the refunded total of the charge is not the sum of its settled parts';
}

/** Why a part asked under another claim may have left then; null when the total is what it was, but for its siblings. */
function movedUnder(earlier: RefundSeriesRow, refundedNow: number, siblings: readonly RefundSeriesRow[]): string | null {
  const still = !ambiguousSince(earlier, siblings) && grownCents(earlier, refundedNow, siblings) === 0;
  return still ? null : 'the refunded total of the charge moved since the part was asked under another claim';
}

/** What the part still owes given the total read now, or why only a person can tell. */
export function weighPart(row: RefundSeriesRow, refundedNow: number, siblings: readonly RefundSeriesRow[], turn: Pick<PartTurn, 'stored' | 'before'> = { stored: row, before: row }): number | string {
  const earlier = askedBefore(turn);
  const asked = row.amountCents ?? 0;
  if (earlier) return movedUnder(earlier, refundedNow, siblings) ?? asked;
  if (baselineOf(row) === null) return maybeLeft(row, refundedNow, siblings) ?? asked;
  // A sibling adopted since, whose money may have landed before or after this baseline.
  if (ambiguousSince(row, siblings)) return 'a sibling refund adopted since the baseline';
  const owed = owedCents(row, refundedNow, siblings);
  const atMost = owedCents(row, refundedNow - unprovenCents(row, refundedNow, siblings), siblings);
  if (atMost > 0 && atMost !== owed) return 'a sibling refund asked since the baseline is not proven';
  return owed;
}

/** A part's marked send with its baseline and no answer, or an older one it was asked over. */
const unansweredSend = (row: RefundSeriesRow): boolean => (markedCents(row) !== null || remembersAnAsk(row)) && baselineOf(row) !== null && row.refusal === 'UNKNOWN';

/**
 * What a series re-opened for `key` starts from. For ANOTHER claim nothing was sent yet, and the baseline
 * goes when nothing of the claim before is open; else it is kept until an attempt compares it, for a
 * process may die before it does (FUT-5306). A part asked with no baseline keeps saying it was asked,
 * and, whatever the claim, that this series did not ask it.
 */
export function baselineFor(stored: RefundSeriesRow, key: Pick<RefundSeriesKey, 'boundTo'>) {
  if (sentUnanswered(stored)) return { lastSentCents: keptMark(stored) };
  // A whole charge says all of it by its refusal: any of its asks would take the whole of it.
  if (!isPart(stored)) return {};
  const another = stored.boundTo !== key.boundTo;
  if (!another) return stored.settledAt !== null && unansweredSend(stored) ? { lastSentCents: overMark(stored) } : {};
  if (openBesideBack(stored)) return { ...NO_BASELINE, lastSentCents: keptMark(stored) };
  if (moneyBack(stored) || answeredNo(stored)) return { ...NO_BASELINE, lastSentCents: NEVER_SENT };
  return baselineOf(stored) === null ? {} : { lastSentCents: keptMark(stored) };
}

/**
 * Whether `row`, read after a save over `marked` was lost, still speaks of the send `marked` was written for: the
 * part was undone and nothing else (one write, which ended it), or series after it keep that ask as open and none
 * can have sent since ({@link hidesNoSend}). A series that started over (above 1) may have been run by a release
 * that marks no send: nothing tells.
 */
function speaksOf(row: RefundSeriesRow, marked: RefundSeriesRow): boolean {
  const writes = row.version - marked.version;
  if (writes === 1 && row.settledHow === 'ENDED' && row.boundTo === marked.boundTo) return true;
  return keepsAnAsk(row) && row.series === 1 && hidesNoSend(row, marked, writes);
}

/**
 * No newer send is hidden behind a row that keeps an older ask. A send takes a claim and a mark, so two writes have
 * no room for one, and the third can only be a later claim, or a series a sibling held back (attempt 0).
 * - Claimed now: taken from a series that may be sending, unless there is nothing to read it back by.
 * - Ended: one write more, and a later claim, undone, would have kept the baseline read before that send.
 */
function hidesNoSend(row: RefundSeriesRow, marked: RefundSeriesRow, writes: number): boolean {
  if (row.settledAt !== null) return row.settledHow === 'ENDED' && (writes <= 3 || (writes === 4 && baselineOf(row) === null));
  if (row.claimedAt !== null) return writes <= 2 && baselineOf(marked) === null;
  return writes <= 2 || (writes === 3 && row.attempt > 0);
}

/**
 * The row once the send of `marked` proved that nothing left, when another writer came first: it says of
 * its asks what it would have, had the answer been in time. Never re-opened: an ended one stays ended,
 * a held one waits for a press. Null when the row may speak of a newer send.
 */
export function answeredLate(row: RefundSeriesRow, marked: RefundSeriesRow, said: Partial<RefundSeriesRow>): RefundSeriesRow | null {
  if (!speaksOf(row, marked)) return null;
  return { ...row, ...said, ...baselineFor({ ...marked, ...said }, row), claimedAt: null };
}

/** A part read back whose figure proves nothing is owed any more: adopted by a CLOSE (a dead claimant's last attempt). */
export function provenBack(row: RefundSeriesRow, readBack: number | null, siblings: readonly RefundSeriesRow[]): boolean {
  if (readBack === null || !isPart(row) || baselineOf(row) === null) return false;
  const owed = weighPart(row, readBack, siblings);
  return typeof owed === 'number' && owed <= 0;
}

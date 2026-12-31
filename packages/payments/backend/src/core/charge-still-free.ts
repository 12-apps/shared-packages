import type { RefundPart } from './refund-part';
import { returnedPartsCents, sumOf } from './refund-parts';
import { openAsks } from './refund-series-open-asks';
import { asksStillOpen, baselineMs, baselineOf, explainedCents, isPart, moneyBack, openBesideBack } from './refund-series-part';
import type { RefundSeriesRow } from './refund-series-store';
import { refundableCents } from './refundable';
import type { ChargeSnapshot } from './types';

/**
 * HOW MUCH OF ONE CHARGE CAN STILL GO BACK (FUT-9338): the stored charge and every refund row of it, read
 * together. Where they can be read in two ways, the answer is the one that leaves LESS free, and `unknown`.
 */

/** Why the figures cannot be trusted. */
export type ChargeFreeDoubt =
  /** More went back than the rows explain: a refund made elsewhere, which may also be beside what the rows returned. */
  | 'RETURNED_UNEXPLAINED'
  /** A refund was sent, no answer came, and nothing stored can tell whether it landed. */
  | 'SENT_UNANSWERED';

export interface ChargeStillFree {
  /** What the charge captured: 0 for one never paid. */
  capturedCents: number;
  /** What is back: given back by the provider, or settled by a person through a row. */
  returnedCents: number;
  /** What may still leave, or left with no answer: rows waiting, claimed, given back to a sibling, or unanswered. */
  onTheWayCents: number;
  /** Captured less both: the three always add up to what was captured. */
  freeCents: number;
  /** The figures cannot be trusted, for `reasons`: a host must not send by itself. */
  unknown: boolean;
  reasons: readonly ChargeFreeDoubt[];
}

const CAPTURED: readonly ChargeSnapshot['status'][] = ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'];

/** Settled as back: by the provider, whether or not its host was told yet (FUT-8466), or by a person. */
const isBack = (row: RefundSeriesRow): boolean => moneyBack(row) || row.settledHow === 'BY_HAND';

/** The row may still be sent: not settled, and not left for a person's press. */
const isLive = (row: RefundSeriesRow): boolean => row.settledAt === null && (!row.exhausted || row.claimedAt !== null);

/** The row's money may be inside a total of the provider's. A hand return may: it can be made in the provider's panel. */
const mayBeInside = (row: RefundSeriesRow): boolean => isBack(row) || asksStillOpen(row);

/** The open asks of a part beyond the one its row counts for, each as a row of its own: any may land beside the others. */
function withOlderAsks(row: RefundSeriesRow): RefundSeriesRow[] {
  const older: RefundSeriesRow = { ...row, settledHow: 'ENDED', refusal: 'UNKNOWN', lastSentCents: null };
  return [row, ...Array.from({ length: openAsks(row) - (openBesideBack(row) ? 0 : 1) }, () => older)];
}

/** What rows take of the charge: a whole one takes everything. */
const takenBy = (rows: readonly RefundSeriesRow[], captured: number): number =>
  rows.reduce((sum, row) => sum + (row.amountCents ?? captured), 0);

/** What a row can explain of the provider's money: its amount, and what its last send asked, when that was less. */
interface Explains {
  cents: number;
  sent: number | null;
}
const explainsOf = (row: RefundSeriesRow): Explains => ({ cents: row.amountCents ?? 0, sent: row.lastSentCents ?? null });

/** Every sum of some of the amounts, up to `most`. */
const sumsOf = (amounts: readonly number[], most: number): Set<number> =>
  amounts.reduce((known, cents) => new Set([...known, ...[...known].map((sum) => sum + cents).filter((sum) => sum <= most)]), new Set([0]));

/** Is `cents` the sum of some of the rows? Any of them may have landed after it was read. */
const addsUp = (cents: number, rows: readonly Explains[]): boolean => sumsOf(rows.map((row) => row.cents), cents).has(cents);

/**
 * What an earlier ask of the same claim may have returned beside the one its part's row counts: a send that stalled
 * past its claim, and landed after the next one was made. Only a part that is read back is ever asked twice.
 */
const askedTwice = (row: RefundSeriesRow): number[] =>
  baselineOf(row) !== null && row.lastSentCents === row.amountCents ? Array.from({ length: row.attempt - 1 }, () => row.amountCents!) : [];

/** What of `rest` the rows do not count: nothing when they add up to it, else the least that more asks of theirs explain, else all of it. */
function uncounted(rest: number, left: readonly Explains[], rows: readonly RefundSeriesRow[]): number {
  const again = [...sumsOf(rows.flatMap(askedTwice), rest)].filter((cents) => addsUp(rest - cents, left));
  return Math.min(rest, ...again);
}

/** The snapshot's parts no row asked for, and what the rows can explain beside the parts they did. */
function matched(parts: readonly RefundPart[], rows: readonly RefundSeriesRow[]) {
  const left = rows.map(explainsOf);
  const strangers = parts.filter(({ cents }) => {
    const exact = left.findIndex((row) => row.cents === cents);
    const at = exact >= 0 ? exact : left.findIndex((row) => row.sent === cents);
    if (at < 0) return true;
    const [row] = left.splice(at, 1);
    // Its last send asked only the rest: what was already gone of it is still the row's to explain.
    if (row!.cents > cents) left.push({ cents: row!.cents - cents, sent: null });
    return false;
  });
  return { strangers, left };
}

const pendingOf = (parts: readonly RefundPart[]): RefundPart[] => parts.filter((part) => part.state === 'PENDING');

/** The refunded total the snapshot tells; 0 when it cannot say. */
function totalOf(snapshot: ChargeSnapshot): number {
  if (snapshot.status === 'REFUNDED') return snapshot.amount.amountCents;
  const left = refundableCents(snapshot);
  return left === null ? 0 : snapshot.amount.amountCents - left;
}

/** Money of the charge that moved through no row, by what the snapshot shows. */
interface Outside {
  cents: number;
  /** What of it is not back yet. */
  leaving: number;
}

/**
 * A part no row asked for is outside. So is the WHOLE of what the total holds beside the parts, when no set of
 * rows adds up to it: the snapshot may be older than every one of them.
 */
function outsideOf(snapshot: ChargeSnapshot, rows: readonly RefundSeriesRow[]): Outside {
  const inside = rows.filter(mayBeInside);
  if (inside.some((row) => !isPart(row))) return { cents: 0, leaving: 0 };
  const parts = snapshot.refundParts ?? [];
  const { strangers, left } = matched(parts, inside);
  const rest = Math.max(0, totalOf(snapshot) - sumOf(parts));
  const unexplained = uncounted(rest, left, inside);
  // On a paid charge the provider's total is all on its way.
  const leaving = sumOf(pendingOf(strangers)) + (snapshot.status === 'PAID' ? unexplained : 0);
  return { cents: sumOf(strangers) + unexplained, leaving };
}

/**
 * Money outside the rows that a part's baseline shows, and an older snapshot does not: the baseline, less the
 * siblings settled before it, when the siblings that may be inside it do not add up to it.
 */
function outsideBaseline(row: RefundSeriesRow, rows: readonly RefundSeriesRow[]): number {
  const before = baselineOf(row) ?? 0;
  // A sibling first asked after this baseline has nothing inside it.
  const siblings = rows.filter((other) => other.subject !== row.subject && mayBeInside(other) && !(baselineMs(other) >= baselineMs(row)));
  if (siblings.some((other) => !isPart(other)) || addsUp(before, siblings.map(explainsOf))) return 0;
  const settled = siblings.filter((other) => Date.parse(other.settledAt ?? '') < baselineMs(row));
  return Math.max(0, before - explainedCents(settled));
}

/** What the snapshot alone proves back. A figure may hold a part still on its way, and a paid charge's is all on its way. */
function provenBackCents(snapshot: ChargeSnapshot): number {
  const parts = snapshot.refundParts ?? [];
  const total = snapshot.status === 'PAID' ? 0 : totalOf(snapshot);
  return Math.max(returnedPartsCents(parts), total - sumOf(pendingOf(parts)));
}

/**
 * Nothing stored can tell whether the row's open ask landed. A settled row is read back by nobody any more; a live
 * part needs a total to be read and the baseline to compare it with, for a total alone may be this package's own record.
 */
function cannotTell(row: RefundSeriesRow, snapshot: ChargeSnapshot): boolean {
  if (!asksStillOpen(row)) return false;
  return row.settledAt !== null || !snapshot.refundedAmount || (isPart(row) && baselineOf(row) === null);
}

/**
 * How much of ONE charge can still go back, from its stored snapshot and ALL its refund rows, both read by the
 * caller on its own transaction ({@link refundRowsOfCharge}). Pure: no provider call, no query, no write.
 *
 * - The snapshot may be OLDER than the rows: a row settled a second ago counts as returned all the same.
 * - A row the provider refused, or one ended with nothing unanswered, counts nowhere, unless the money landed.
 * - A row sent with no answer counts in full, whoever settled or ended it since, until its money is seen back; so
 *   does a whole refund undone while an attempt of it was claimed, unless that very attempt then says "no". A "no" to
 *   a later ask frees nothing of an earlier one with no answer (FUT-8801), of the same claim or another. One settled
 *   by hand counts twice: what the person returned, and what was sent.
 * - A part counts once for every ask of it still open that was undone, or made under another claim. The asks of one
 *   claim count once, however many had no answer: each was read back before the next.
 *
 * THE LIMIT: a part of a provider that reports its total, whose send stalled past its claim, is asked again when the
 * total has not moved; both may land. A snapshot newer than both shows it, and the figure is exact, and `unknown`. With
 * an OLDER one `freeCents` is too high by the part's amount for each such ask that landed beside the counted one,
 * and stays so until the charge is read again: nothing in the rows says it, and a settled part is read by nobody. A
 * door that moves money reads the charge, and takes its figure from that snapshot, before it sends.
 *
 * IT SEES ONLY THIS PACKAGE'S RECORDS. A host with money returned outside them (cash, a hand return, a record of
 * its own) must take the LOWER of `freeCents` and what it still owes: of a card of 7100 with 3200 handed back in
 * cash, `freeCents` is still 7100. A refund made in the provider's panel is seen once the snapshot or a baseline
 * shows it; one of exactly a row's amount, or of the sum of several rows', reads as theirs where no baseline tells
 * them apart.
 *
 * A ROW KEEPS ONE RETURN. A refund that came back, whole or part, and was opened again under another `boundTo` is one
 * row still: its first return is gone from it, and is counted only once the snapshot shows it.
 */
export function chargeStillFree(snapshot: ChargeSnapshot, rowsOfCharge: readonly RefundSeriesRow[]): ChargeStillFree {
  const captured = CAPTURED.includes(snapshot.status) ? snapshot.amount.amountCents : 0;
  if (captured <= 0) return { capturedCents: 0, returnedCents: 0, onTheWayCents: 0, freeCents: 0, unknown: false, reasons: [] };
  const rows = rowsOfCharge.filter((row) => row.provider === snapshot.provider && row.providerChargeId === snapshot.providerChargeId).flatMap(withOlderAsks);

  const shown = outsideOf(snapshot, rows);
  const outside = Math.max(shown.cents, ...rows.map((row) => outsideBaseline(row, rows)));
  const back = takenBy(rows.filter(isBack), captured);
  const leaving = takenBy(rows.filter((row) => isLive(row) || asksStillOpen(row)), captured);

  const returnedCents = Math.min(captured, Math.max(back + outside - shown.leaving, provenBackCents(snapshot)));
  const onTheWayCents = Math.min(captured - returnedCents, Math.max(0, back + leaving + outside - returnedCents));
  const reasons: ChargeFreeDoubt[] = [];
  if (outside > 0) reasons.push('RETURNED_UNEXPLAINED');
  if (rows.some((row) => cannotTell(row, snapshot))) reasons.push('SENT_UNANSWERED');
  return { capturedCents: captured, returnedCents, onTheWayCents, freeCents: captured - returnedCents - onTheWayCents, unknown: reasons.length > 0, reasons };
}

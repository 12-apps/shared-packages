import type { RefundSeriesRow } from './refund-series-store';

/**
 * What a part's row remembers of the asks before its own that got no answer (FUT-9338): one undone while it was on
 * the wire, or one of another claim. No answer to a newer ask says anything of them. A negative `lastSentCents` holds
 * how many there are, and what became of the series' own ask since.
 *
 * Never run this release beside 4.89.0 or 4.89.1, nor roll back to them: they know -1 alone, read any other mark as
 * "no send marked", and may return a part twice. A host raises to it straight from 4.88.0 or earlier, which know no
 * negative mark: beside them it is as 4.89.0 was.
 */

/** Nothing was sent since: the baseline beside it, if any, is of the older ask, not of this claim's. */
const KEPT = 0;
/** This series' own ask was answered, or is still to be made; a baseline beside it is its own. */
const OVER = 1;
/** This series' own ask was sent too, and has no answer. */
const SENT = 2;
const STATES = 3;

const markOf = (older: number, state: number): number => -(STATES * (older - 1) + state + 1);

type Marked = Pick<RefundSeriesRow, 'lastSentCents'>;

/** The older asks the row remembers, and its own state; null when it remembers none. */
function olderOf({ lastSentCents }: Marked): { older: number; state: number } | null {
  if (lastSentCents == null || lastSentCents >= 0) return null;
  const at = -lastSentCents - 1;
  return { older: Math.floor(at / STATES) + 1, state: at % STATES };
}

/** Asks with no answer that a row whose last ask is open stands for. */
export function openAsks(row: Marked): number {
  const known = olderOf(row);
  return known === null ? 1 : known.older + (known.state === SENT ? 1 : 0);
}

/** An older ask is still open. */
export const remembersAnAsk = (row: Marked): boolean => olderOf(row) !== null;

/** The row keeps the open ask of a series before this one, and nothing was sent through it since. */
export const keepsAnAsk = (row: Marked): boolean => olderOf(row)?.state === KEPT;

/** The mark of a row re-opened by another claim, or with nothing to compare: its open asks are all older ones. */
export const keptMark = (row: Marked): number => markOf(openAsks(row), KEPT);

/** The mark of a row undone and asked again under its own claim. */
export const overMark = (row: Marked): number => markOf(openAsks(row), OVER);

/** The mark of a send of `cents`. */
export function sendMark(row: Marked, cents: number | null): number | null {
  const known = olderOf(row);
  return known === null ? cents : markOf(known.older, SENT);
}

/**
 * What a row keeps when its send hears "no" or "not yet": the answer speaks of that send alone (FUT-8801). `said` is
 * the row before the send. An ask it had open, of this series, of one undone, of another claim or of a claimant that
 * died, is as open as it was; nothing before it was, and the answer is the row's.
 */
export function heardOver(row: RefundSeriesRow, said: Partial<RefundSeriesRow>): Partial<RefundSeriesRow> {
  const known = olderOf(row);
  if (known === null) return said.refusal === 'UNKNOWN' && (row.amountCents === null || wasAsked(said)) ? { refusal: 'UNKNOWN' } : {};
  const ownOpen = olderOf({ lastSentCents: said.lastSentCents })?.state === SENT;
  return { refusal: 'UNKNOWN', lastSentCents: markOf(known.older, ownOpen ? SENT : OVER) };
}

/** The part's row marks a send, or the baseline before one: a part pressed with nothing stored reads UNKNOWN too. */
const wasAsked = (said: Partial<RefundSeriesRow>): boolean => Boolean(said.lastSentCents) || said.refundedBeforeCents != null;

/** What finding its money back changes of the row: ONE of its open asks landed, the others may still. */
export function adoptedOver(row: Marked): Marked {
  if (!remembersAnAsk(row)) return {};
  const left = openAsks(row) - 1;
  return { lastSentCents: left > 0 ? markOf(left, OVER) : null };
}

/** The mark of a part whose send of `cents` went back: the older asks may still land beside it. */
export function settledMark(row: Marked, cents: number | null): number | null {
  const known = olderOf(row);
  return known === null ? cents : markOf(known.older, OVER);
}

import { ProviderRequestError } from '../core/errors';
import type { PaymentProviderAdapter } from '../core/provider';
import type { ChargeLookup } from '../core/settlement-hints';
import type { ChargeSnapshot, ResolvedCredentials } from '../core/types';
import { intentSnapshot, type StripePaymentIntent } from './stripe-charges';
import { NAME, stripeRequest } from './stripe-http';
import { methodOf } from './stripe-operations';
import { stubFindChargeByReference } from './stub-fault';

const PROBE_PAGE_SIZE = 100;
/** The fewest pages a lookup may read: 15 minutes of a window, at about 33 payment intents a minute. */
const PROBE_MIN_PAGES = 5;
/** The most: both sides of a moment, at the same rate. */
const PROBE_MAX_PAGES = 10;

/** The seconds to list. With no `lte` there is no upper limit. */
interface Seconds {
  gte: number;
  lte?: number;
}

/** One lookup. `now` is its ONLY reading of the clock: every window and every proof counts from it. */
interface Ask {
  reference: string;
  credentials: ResolvedCredentials;
  now: number;
}

/**
 * Reconciliation probe.
 *
 * Deliberately built on `GET /v1/payment_intents` (the LIST endpoint) rather
 * than `/v1/payment_intents/search`, even though search can filter on
 * metadata directly and would be one call instead of several. Stripe's search
 * index is documented as lagging behind by up to a minute for newly created
 * objects — and this probe runs seconds after a charge was attempted, which
 * is precisely the interval search cannot see. A stale "no results" would be
 * read as proof that nothing was charged, and the walk would go create a
 * second charge on the next provider. The list endpoint reads the primary
 * datastore, so it has no such window.
 *
 * Null only after a complete read of the time around the attempt (FUT-9790).
 * With no time to read around, or the page budget spent before the end, this
 * THROWS: neither is proof of absence, and the walk must not treat it as such.
 */
async function probePage(
  credentials: ResolvedCredentials,
  created: Seconds,
  startingAfter: string | undefined,
): Promise<{ intents: StripePaymentIntent[]; hasMore: boolean }> {
  const res = await stripeRequest<{ data?: StripePaymentIntent[]; has_more?: boolean }>(
    '/v1/payment_intents',
    credentials,
    {
      method: 'GET',
      body: {
        limit: PROBE_PAGE_SIZE,
        created,
        ...(startingAfter ? { starting_after: startingAfter } : {}),
      },
    },
  );
  return { intents: res.data ?? [], hasMore: res.has_more === true };
}

/**
 * How far to each side of the time it is given a lookup by date reads. The time
 * is ours (sent, or recorded once the answer was lost) and the provider's stamp
 * is its own: 15 minutes covers the two clocks and a slow answer. It does not
 * cover every hung socket: a recorded time is stamped after the create and the
 * lookup that followed it, and neither has a deadline, so together they can
 * hang for longer than this.
 */
const LOOKUP_SLACK_MS = 900_000;

/** The seconds to list, from the slack before the first attempt to the slack after the last. */
function probeWindow(reference: string, first?: Date, last?: Date): Required<Seconds> {
  const from = first?.getTime() ?? Number.NaN;
  const until = last?.getTime() ?? Number.NaN;
  // Written so that a date that is none fails it too.
  if (!(from <= until)) {
    throw new ProviderRequestError(
      NAME,
      `Cannot look for the charge of reference ${reference}: when it was tried is not known, ` +
        'so finding nothing would prove nothing',
      { retriable: false },
    );
  }
  return {
    gte: Math.floor((from - LOOKUP_SLACK_MS) / 1000),
    lte: Math.ceil((until + LOOKUP_SLACK_MS) / 1000),
  };
}

/**
 * How many pages of the time of an attempt may be read: 5 for each 15 minutes
 * of it already past, rounded up to a page, never under 5 and never over 10.
 * Past is counted at the moment the caller took as now.
 */
function pageBudget(created: Seconds, askedAt: number): number {
  const secondsPast = Math.floor(askedAt / 1000) - created.gte;
  const pages = Math.ceil((secondsPast * 1000 * PROBE_MIN_PAGES) / LOOKUP_SLACK_MS);
  return Math.min(PROBE_MAX_PAGES, Math.max(PROBE_MIN_PAGES, pages));
}

function snapshotOf(hit: StripePaymentIntent, reference: string): ChargeSnapshot {
  return intentSnapshot(hit, {
    currency: (hit.currency ?? 'brl').toUpperCase(),
    method: methodOf(hit),
    id: hit.id ?? reference,
  });
}

/**
 * The charge of this reference made in these seconds. Null once every one made
 * from `provenFrom` on was read without it.
 */
async function readBack(
  { reference, credentials }: Ask,
  created: Seconds,
  budget: number,
  provenFrom = created.gte,
): Promise<ChargeSnapshot | null> {
  let startingAfter: string | undefined;
  let oldest: number | undefined;

  for (let page = 0; page < budget; page += 1) {
    const { intents, hasMore } = await probePage(credentials, created, startingAfter);
    const hit = intents.find((intent) => intent.metadata?.['reference'] === reference);
    if (hit) return snapshotOf(hit, reference);
    // A complete read of the window with no match IS proof of absence.
    if (!hasMore) return null;
    const last = intents[intents.length - 1];
    startingAfter = last?.id;
    oldest = last?.created;
    // More to read, and no id to read on from.
    if (!startingAfter) break;
  }
  // Newest first: one older than that second means every later one was read.
  if (oldest !== undefined && oldest < provenFrom) return null;

  throw new ProviderRequestError(
    NAME,
    `Reconciliation probe for reference ${reference} ended before the last page (limit ${budget}); ` +
      'the outcome is undetermined, not absent',
    { retriable: true },
  );
}

/** A canceled charge took no money: it neither ends the look nor is added by the second one. */
function isLive(found: ChargeSnapshot | null): boolean {
  return found !== null && found.status !== 'CANCELED';
}

/** The second from which around now must be read before "no charge": 15 minutes before the one clock reading. */
const nowFrom = ({ now }: Ask): number => Math.floor((now - LOOKUP_SLACK_MS) / 1000);

/**
 * The time of the attempts, whole. What was made from `provenAfter` on is
 * already known to hold no charge, and is not read again.
 */
async function readAttempts(
  ask: Ask,
  { attemptedFrom, attemptedUntil, askedAt }: ChargeLookup,
  provenAfter = Number.POSITIVE_INFINITY,
): Promise<ChargeSnapshot | null> {
  const window = probeWindow(ask.reference, attemptedFrom, attemptedUntil);
  const created = { gte: window.gte, lte: Math.min(window.lte, provenAfter - 1) };
  if (created.lte < created.gte) return null;
  return readBack(ask, created, pageBudget(created, askedAt?.getTime() ?? ask.now));
}

/**
 * Around now, from 15 minutes before the caller's now or before our own
 * reading, whichever is earlier: a clock that stepped back must not leave out
 * what the caller's now took in. There is no upper limit: the charge of a
 * create that hung, or one stamped by a clock ahead of ours, is newer than any
 * limit we could name. 5 pages whoever asks: a proof that reads more of these
 * minutes says "no charge", and charges again, where 5 would stop.
 */
async function readAroundNow(ask: Ask, callersNow = new Date(ask.now)): Promise<ChargeSnapshot | null> {
  const from = nowFrom(ask);
  const { gte } = probeWindow(ask.reference, callersNow, callersNow);
  return readBack(ask, { gte: Math.min(from, gte) }, PROBE_MIN_PAGES, from);
}

/**
 * Around now first, then the time of the attempts. Null needs both read. Once
 * around now is proven, the attempts are read only up to where that proof
 * begins, so a stop minutes old does not read the same busy minutes twice.
 * When it is not, they are read whole, and can only add a charge.
 */
async function readNowThenAttempts(ask: Ask, lookup: ChargeLookup): Promise<ChargeSnapshot | null> {
  const also = lookup.alsoAround;
  const aroundNow = readAroundNow(ask, also?.required ? also.at : lookup.askedAt);
  // null is the proof that none was made; undefined, that it could not be read.
  const recent = await aroundNow.catch(() => undefined);
  if (recent && isLive(recent)) return recent;
  const older = await readAttempts(ask, lookup, recent === null ? nowFrom(ask) : undefined);
  if (isLive(older)) return older;
  // Could around now not be read, its error is thrown here, after the attempts' own.
  return (await aroundNow) ?? older;
}

/**
 * The time given first, then `alsoAround`, read when no charge was found there
 * or that time could not be read. A charge in either is the answer. With none,
 * a `required` moment that could not be read throws, as the time given always
 * does.
 */
async function readThenAlso(ask: Ask, lookup: ChargeLookup): Promise<ChargeSnapshot | null> {
  const proof = lookup.aroundNow === 'ONLY'
    ? readAroundNow(ask, lookup.askedAt ?? lookup.attemptedFrom)
    : readAttempts(ask, lookup);
  const found = await proof.catch(() => null);
  const also = lookup.alsoAround;
  if (!also || isLive(found)) return proof;
  const other = readAttempts(ask, { attemptedFrom: also.at, attemptedUntil: also.at, askedAt: lookup.askedAt });
  const added = await other.catch(() => null);
  if (isLive(added)) return added;
  // The error of the time given comes first when neither could be read.
  await proof;
  if (also.required) await other;
  return proof;
}

/** See {@link ChargeLookup}: `aroundNow` says which times make the proof. */
export const findChargeByReference: NonNullable<
  PaymentProviderAdapter['findChargeByReference']
> = async (reference, credentials, lookup = {}) => {
  if (credentials.stub) return stubFindChargeByReference(NAME, credentials);
  const ask: Ask = { reference, credentials, now: Date.now() };
  return lookup.aroundNow === 'ALSO' ? readNowThenAttempts(ask, lookup) : readThenAlso(ask, lookup);
};

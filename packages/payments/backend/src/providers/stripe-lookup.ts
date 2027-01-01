import { ProviderRequestError } from '../core/errors';
import type { PaymentProviderAdapter } from '../core/provider';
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
  created: { gte: number; lte: number },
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
function probeWindow(reference: string, first?: Date, last?: Date): { gte: number; lte: number } {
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
 * How many pages of a window may be read: 5 for each 15 minutes of it already
 * past, rounded up to a page, never under 5 and never over 10. Not a flat 10:
 * around now only 15 minutes can hold a charge, and a proof that reads more of
 * them than 5 pages says "no charge", and charges again, where 5 would stop.
 */
function pageBudget(created: { gte: number }): number {
  const secondsPast = Math.floor(Date.now() / 1000) - created.gte;
  const pages = Math.ceil((secondsPast * 1000 * PROBE_MIN_PAGES) / LOOKUP_SLACK_MS);
  return Math.min(PROBE_MAX_PAGES, Math.max(PROBE_MIN_PAGES, pages));
}

/** The charge of this reference made between these moments; null once all of it was read without it. */
async function findBetween(
  reference: string,
  credentials: ResolvedCredentials,
  first?: Date,
  last?: Date,
): Promise<ChargeSnapshot | null> {
  const created = probeWindow(reference, first, last);
  const budget = pageBudget(created);
  let startingAfter: string | undefined;

  for (let page = 0; page < budget; page += 1) {
    const { intents, hasMore } = await probePage(credentials, created, startingAfter);
    const hit = intents.find((intent) => intent.metadata?.['reference'] === reference);
    if (hit) {
      return intentSnapshot(hit, {
        currency: (hit.currency ?? 'brl').toUpperCase(),
        method: methodOf(hit),
        id: hit.id ?? reference,
      });
    }
    // A complete read of the window with no match IS proof of absence.
    if (!hasMore) return null;
    startingAfter = intents[intents.length - 1]?.id;
    // More to read, and no id to read on from.
    if (!startingAfter) break;
  }

  throw new ProviderRequestError(
    NAME,
    `Reconciliation probe for reference ${reference} ended before the last page (limit ${budget}); ` +
      'the outcome is undetermined, not absent',
    { retriable: true },
  );
}

/**
 * The time of the attempts is the proof; `alsoAround` is read when no charge
 * was found there, or that time could not be read, and can only add one. A
 * canceled charge took no money, so it neither ends the look nor is added.
 */
export const findChargeByReference: NonNullable<
  PaymentProviderAdapter['findChargeByReference']
> = async (reference, credentials, lookup) => {
  if (credentials.stub) return stubFindChargeByReference(NAME, credentials);
  const proof = findBetween(reference, credentials, lookup?.attemptedFrom, lookup?.attemptedUntil);
  const found = await proof.catch(() => null);
  const also = lookup?.alsoAround;
  if (!also || (found && found.status !== 'CANCELED')) return proof;
  const added = await findBetween(reference, credentials, also, also).catch(() => null);
  return added && added.status !== 'CANCELED' ? added : proof;
};

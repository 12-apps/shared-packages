import type { AttemptFlights } from './attempt-flights';
import { resolveProvider } from './charge-attempt';
import {
  adoptFound,
  type AttemptRecordContext,
  type ChargeWalkDeps,
  persistCreated,
  recordNoCharge,
} from './charge-context';
import { probe } from './charge-probe';
import { withExchangeContext } from './exchange-log';
import { describeFailure } from './failover';
import type { ChargeAttemptRecord, StoredCharge } from './ports';
import type { PaymentProviderAdapter } from './provider';
import { withoutFloor } from './refund-parts';
import { isTerminal } from './status';
import type { ChargeSnapshot, ChargeStatus, MerchantRef, ProviderName, ResolvedCredentials } from './types';

/**
 * ASKING ABOUT AN EARLIER ATTEMPT, never charging (FUT-9770).
 *
 * A charge whose answer was lost is settled by the next `charge` with its key,
 * which then goes on to charge when the provider has nothing. A host that no
 * longer wants the money (the card is gone, the plan ended) needs the first
 * half alone. This is it: the same reads, the same records, and no path that
 * reaches `createCharge`.
 *
 * It is stricter than the walk in one way. The walk skips a ledger row it
 * cannot use and charges on; here a skipped row would read as "nothing
 * happened", so anything that is not an answer is said to be one that is not.
 */

/** Which earlier attempt is asked about. */
export interface AttemptQuestion {
  /** The key the charge was made with. */
  idempotencyKey: string;
  /** The reference the charge was made with: what the provider is asked for. */
  reference: string;
}

/** Why nobody can say whether the attempt took the money. */
export type CannotSayReason =
  | 'PROVIDER_UNREGISTERED'
  /** Disconnected, or turned off by the merchant. */
  | 'PROVIDER_NOT_CONNECTED'
  /** The provider cannot be asked by reference. */
  | 'LOOKUP_UNSUPPORTED'
  /** The provider was asked and did not answer. */
  | 'LOOKUP_FAILED'
  /** The store confirms this provider's charges; the provider knows nothing. */
  | 'CONFIRMED_BY_HAND'
  /** The attempt created a charge and recorded no id for it. */
  | 'NO_CHARGE_ID'
  /** The charge the attempt names, or the provider found, is another key's. */
  | 'ANOTHER_KEYS_CHARGE'
  /** The attempt was made with another reference than the one asked about. */
  | 'REFERENCE_MISMATCH'
  /** An attempt is recorded that neither proves a charge nor the lack of one. */
  | 'ATTEMPT_UNPROVEN'
  /** Two providers each hold a charge that has, or can still take, the money. */
  | 'MORE_THAN_ONE_CHARGE'
  /** The charge exists and our own store refused it; `error` names it. */
  | 'CHARGE_NOT_SAVED';

export type AttemptAnswer =
  /**
   * Nothing is recorded under the key. NOT proof that nothing was charged: an
   * attempt is recorded only once the provider answers, so another process may
   * be mid-charge. The host decides by the age of its own row.
   */
  | { answer: 'NO_ATTEMPT' }
  /**
   * Proven: no attempt recorded under the key left a charge. Like `NO_ATTEMPT`,
   * it knows nothing of a charge another process is making right now.
   */
  | { answer: 'NO_CHARGE' }
  /** The stored charge, in whatever state: read `charge.snapshot.status`. */
  | { answer: 'CHARGE'; charge: StoredCharge }
  /**
   * Not an answer about the money: do not charge. `reason` says what may
   * settle it: asking again later, or only a person (the README has the table).
   * With several, the first. A failed lookup is in `error` and nowhere else:
   * `onProviderFailure` is not told.
   */
  | {
      answer: 'CANNOT_SAY';
      reason: CannotSayReason;
      provider: ProviderName;
      /** Operator-facing detail, for a log line. */
      message: string;
      /** What was thrown, when something was. */
      error?: unknown;
    };

export interface AttemptResolveMethods {
  /**
   * Optional on the interface so a host's own gateway fake keeps compiling;
   * `createPaymentsGateway` always provides it.
   *
   * Ask what became of an earlier `charge`, WITHOUT ever charging: the charge
   * it left (found at the provider and stored first when only the provider has
   * it), the proof that there is none, or the reason nobody can say. It throws
   * only when a store of the host's own cannot be read.
   *
   * It waits for a `charge` in flight under the same key in this process, and
   * such a `charge` waits for it.
   */
  resolveAttempt?(merchant: MerchantRef, question: AttemptQuestion): Promise<AttemptAnswer>;
}

type CannotSay = Extract<AttemptAnswer, { answer: 'CANNOT_SAY' }>;

interface Ask {
  deps: ChargeWalkDeps;
  merchant: MerchantRef;
  question: AttemptQuestion;
}

function cannotSay(reason: CannotSayReason, provider: ProviderName, message: string, error?: unknown): CannotSay {
  return { answer: 'CANNOT_SAY', reason, provider, message, ...(error === undefined ? {} : { error }) };
}

/** The gateway's `resolveAttempt`, one turn at a time with its `charge`. */
export function resolveAttemptAt(
  deps: ChargeWalkDeps,
  flights: AttemptFlights,
): Required<AttemptResolveMethods>['resolveAttempt'] {
  return (merchant, question) =>
    flights.ask(merchant, question.idempotencyKey, () => answerAttempt({ deps, merchant, question }));
}

async function answerAttempt(ask: Ask): Promise<AttemptAnswer> {
  const { deps, merchant, question } = ask;
  const stored = await deps.charges.findByIdempotencyKey(merchant, question.idempotencyKey);
  if (stored) return { answer: 'CHARGE', charge: stored };
  // Not caught: unread attempts are not "no attempt" (see `loadHistory`).
  const rows = await deps.attempts.listByIdempotencyKey(merchant, question.idempotencyKey);
  if (rows.length === 0) return { answer: 'NO_ATTEMPT' };

  for (const row of rows) {
    if (row.providerChargeId && (await isAnothersCharge(ask, row.provider, row.providerChargeId))) {
      return anothersCharge(row.provider, row.providerChargeId);
    }
  }
  const created = rows.filter((row) => row.outcome === 'SUCCEEDED' || row.outcome === 'ADOPTED');
  const unnamed = created.find((row) => !row.providerChargeId);
  if (unnamed) {
    return cannotSay('NO_CHARGE_ID', unnamed.provider, `a ${unnamed.outcome} attempt on ${unnamed.provider} recorded no charge id`);
  }
  const last = created.at(-1);
  return last?.providerChargeId ? fetchCreated(ask, last, last.providerChargeId) : answerUncreated(ask, rows);
}

/**
 * No attempt created a charge that we know of: every stop nobody has answered
 * is asked about, and only then does the absence of a charge count as proof.
 */
async function answerUncreated(ask: Ask, rows: ChargeAttemptRecord[]): Promise<AttemptAnswer> {
  const found: FoundCharge[] = [];
  const unsaid: CannotSay[] = [];
  let attemptNo = Math.max(...rows.map((row) => row.attemptNo));
  for (const stopped of openStops(rows)) {
    attemptNo += 1;
    const said = await askAboutStopped(ask, stopped, attemptNo);
    if (said === null) continue;
    if ('answer' in said) unsaid.push(said);
    else found.push(said);
  }

  const holding = found.filter(({ snapshot }) => mayHoldMoney(snapshot.status));
  const [first, second] = holding;
  if (first && second) return moreThanOne(first, holding);
  if (first) return adopt(ask, first);
  // A charge that holds no money does not speak for a provider that could not say.
  const unproven = rows.find((row) => !provesNoCharge(row));
  if (unproven) unsaid.push(cannotSay('ATTEMPT_UNPROVEN', unproven.provider, `a ${unproven.outcome} attempt on ${unproven.provider} does not prove that it charged nothing`));
  if (unsaid[0]) return unsaid[0];
  const last = found.at(-1);
  return last ? adopt(ask, last) : { answer: 'NO_CHARGE' };
}

/** A charge a provider has and our store does not, and the number its record takes. */
interface FoundCharge {
  provider: ProviderName;
  attemptNo: number;
  snapshot: ChargeSnapshot;
}

/**
 * The stops still to be asked about, one for each provider and reference.
 *
 * Only a later check of the SAME provider, by the same reference, that found
 * no charge answers a stop. Any other later row speaks for its own attempt
 * alone: another process may have been refused, declined or skipped while the
 * stopped attempt took the money.
 */
function openStops(rows: ChargeAttemptRecord[]): ChargeAttemptRecord[] {
  const open = new Map<string, ChargeAttemptRecord>();
  for (const row of rows) {
    const key = JSON.stringify([row.provider, row.reference]);
    if (row.outcome === 'STOPPED') open.set(key, row);
    else if (row.probeResult === 'NOT_CHARGED') open.delete(key);
  }
  return [...open.values()];
}

/** An attempt that, by its own record, left no charge. A stop is not judged here: `openStops` has it. */
function provesNoCharge(row: ChargeAttemptRecord): boolean {
  if (row.outcome === 'SKIPPED' || row.outcome === 'DECLINED' || row.outcome === 'STOPPED') return true;
  return row.failureBucket === 'DEFINITELY_NOT_CHARGED' || row.probeResult === 'NOT_CHARGED';
}

/** The buyer's money is there, or can still be taken. */
function mayHoldMoney(status: ChargeStatus): boolean {
  return !isTerminal(status) || status === 'PAID' || status === 'PARTIALLY_REFUNDED';
}

/** One key stores one charge: answering either would hide the other. */
function moreThanOne(first: FoundCharge, all: FoundCharge[]): CannotSay {
  const names = all.map(({ provider, snapshot }) => `${snapshot.providerChargeId} on ${provider}`).join(', ');
  return cannotSay('MORE_THAN_ONE_CHARGE', first.provider, `more than one provider holds a charge for this attempt: ${names}`);
}

function adopt(ask: Ask, { provider, attemptNo, snapshot }: FoundCharge): Promise<AttemptAnswer> {
  return saved(ask, provider, () => adoptFound(ask.deps, contextOf(ask, attemptNo), provider, snapshot));
}

/** The provider may hold a charge: ask it by reference. `null` is its proof, recorded, that it holds none. */
async function askAboutStopped(ask: Ask, stopped: ChargeAttemptRecord, attemptNo: number): Promise<FoundCharge | CannotSay | null> {
  const { deps, question } = ask;
  const { provider } = stopped;
  const able = await providerToAsk(ask, stopped);
  if ('answer' in able) return able;

  const found = await withExchangeContext({ attempt: attemptNo }, () => probe(able.adapter, question.reference, able.creds));
  if (found.result === 'UNSUPPORTED') {
    return cannotSay('LOOKUP_UNSUPPORTED', provider, `provider ${provider} has no lookup by reference`);
  }
  if (found.result === 'PROBE_FAILED') return lookupFailed(provider, found.error);
  if (found.result === 'NOT_CHARGED' || !found.snapshot) {
    await recordNoCharge(deps, contextOf(ask, attemptNo), provider);
    return null;
  }
  const { snapshot } = found;
  // Before the record: adopting another key's charge would file it under this one.
  if (await isAnothersCharge(ask, provider, snapshot.providerChargeId)) {
    return anothersCharge(provider, snapshot.providerChargeId);
  }
  return { provider, attemptNo, snapshot };
}

/** The provider created a charge our store lost: fetch it by its id. */
async function fetchCreated(ask: Ask, row: ChargeAttemptRecord, id: string): Promise<AttemptAnswer> {
  const { provider, attemptNo } = row;
  const able = await providerToAsk(ask, row);
  if ('answer' in able) return able;

  return withExchangeContext({ attempt: attemptNo }, async () => {
    let snapshot;
    try {
      snapshot = withoutFloor(await able.adapter.getCharge(id, able.creds));
    } catch (error) {
      return lookupFailed(provider, error);
    }
    return saved(ask, provider, () => persistCreated(ask.deps, contextOf(ask, attemptNo), provider, snapshot, true));
  });
}

/** The attempt's provider, when asking it about this reference means something. */
async function providerToAsk(
  ask: Ask,
  row: ChargeAttemptRecord,
): Promise<{ adapter: PaymentProviderAdapter; creds: ResolvedCredentials } | CannotSay> {
  const { provider } = row;
  if (row.reference !== ask.question.reference) {
    return cannotSay('REFERENCE_MISMATCH', provider, `the attempt on ${provider} was made with reference ${row.reference}, not ${ask.question.reference}`);
  }
  const resolved = await resolveProvider(ask.deps, ask.merchant, provider, null);
  if ('skip' in resolved) {
    const reason = resolved.reason === 'UNKNOWN_PROVIDER' ? 'PROVIDER_UNREGISTERED' : 'PROVIDER_NOT_CONNECTED';
    return cannotSay(reason, provider, resolved.skip);
  }
  // Its read knows nothing, and the walk's way out is `createCharge`.
  if (resolved.adapter.capabilities.confirmation === 'MANUAL') {
    return cannotSay('CONFIRMED_BY_HAND', provider, `only the store can confirm a charge on ${provider}`);
  }
  return resolved;
}

/** Store the charge, and answer it only when the row that comes back is ours. */
async function saved(ask: Ask, provider: ProviderName, save: () => Promise<StoredCharge>): Promise<AttemptAnswer> {
  let charge: StoredCharge;
  try {
    charge = await save();
  } catch (error) {
    return cannotSay('CHARGE_NOT_SAVED', provider, describeFailure(error), error);
  }
  // The store answers an insert it already has with the row it has.
  return isOurs(ask, charge) ? { answer: 'CHARGE', charge } : anothersCharge(provider, charge.providerChargeId);
}

function contextOf({ merchant, question }: Ask, attemptNo: number): AttemptRecordContext {
  return { merchant, input: question, attemptNo };
}

function isOurs({ merchant, question }: Ask, charge: StoredCharge): boolean {
  return charge.idempotencyKey === question.idempotencyKey
    && charge.merchant.kind === merchant.kind
    && charge.merchant.id === merchant.id;
}

/** Unlike the walk's `namesAnotherAttemptsCharge`, whatever state the other charge is in. */
async function isAnothersCharge(ask: Ask, provider: ProviderName, id: string): Promise<boolean> {
  const existing = await ask.deps.charges.findByProviderChargeId(provider, id);
  return existing !== null && !isOurs(ask, existing);
}

function anothersCharge(provider: ProviderName, id: string): CannotSay {
  return cannotSay('ANOTHER_KEYS_CHARGE', provider, `charge ${id} on ${provider} belongs to another idempotency key`);
}

function lookupFailed(provider: ProviderName, error: unknown): CannotSay {
  return cannotSay('LOOKUP_FAILED', provider, describeFailure(error), error);
}

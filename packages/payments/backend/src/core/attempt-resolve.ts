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
import type { CallMark } from './cycle-mark';
import { withExchangeContext } from './exchange-log';
import { describeFailure } from './failover';
import type { ChargeAttemptRecord, StoredCharge } from './ports';
import type { PaymentProviderAdapter } from './provider';
import { withoutFloor } from './refund-parts';
import { isTerminal } from './status';
import { openCalls, type OpenLookup, openStops } from './stopped-attempts';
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
  /**
   * The calls the host marked before making them (`core/cycle-mark.ts`). Each
   * provider is then asked from the first call to the last, whatever is
   * recorded: a call whose process died left no record. Only a stored charge
   * that was not declined makes that needless. Absent: as before.
   */
  calls?: CallMark;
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
  /** Two charges have, or can still take, the money; or one does beside the stored one, which was declined. */
  | 'MORE_THAN_ONE_CHARGE'
  /** The charge exists and our own store refused it; `error` names it. */
  | 'CHARGE_NOT_SAVED';

export type AttemptAnswer =
  /**
   * Nothing is recorded under the key and no call was marked. NOT proof that nothing was charged: an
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
  const { calls } = question;
  if (stored && !(calls && isDeclined(stored))) return { answer: 'CHARGE', charge: stored };
  // Not caught: unread attempts are not "no attempt" (see `loadHistory`).
  const rows = await deps.attempts.listByIdempotencyKey(merchant, question.idempotencyKey);
  if (rows.length === 0 && !calls) return { answer: 'NO_ATTEMPT' };

  const unusable = await unusableRecord(ask, rows);
  if (unusable) return unusable;
  const created = rows.filter(createdCharge);
  if (calls) return answerMarked(ask, { rows, created, calls, stored });
  const last = created.at(-1);
  if (!last) return answerFrom(ask, rows, await askAll(ask, rows, openStops(rows)));
  const read = await readCreated(ask, last);
  return 'answer' in read ? read : adopt(ask, read);
}

/**
 * A decline speaks for its own call alone: a marked one beside it may have
 * taken the money, and the store answers that one with the declined row too.
 */
function isDeclined({ snapshot }: StoredCharge): boolean {
  return snapshot.status === 'DECLINED';
}

function createdCharge({ outcome }: ChargeAttemptRecord): boolean {
  return outcome === 'SUCCEEDED' || outcome === 'ADOPTED';
}

/** A recorded charge that is another key's, or that nobody can look up. */
async function unusableRecord(ask: Ask, rows: ChargeAttemptRecord[]): Promise<CannotSay | null> {
  for (const row of rows) {
    if (row.providerChargeId && (await isAnothersCharge(ask, row.provider, row.providerChargeId))) {
      return anothersCharge(row.provider, row.providerChargeId);
    }
  }
  const unnamed = rows.find((row) => createdCharge(row) && !row.providerChargeId);
  return unnamed ? noChargeId(unnamed) : null;
}

function noChargeId({ provider, outcome }: ChargeAttemptRecord): CannotSay {
  return cannotSay('NO_CHARGE_ID', provider, `a ${outcome} attempt on ${provider} recorded no charge id`);
}

/** What the providers said: the charges they hold, and those nobody could ask about. */
interface Said {
  found: FoundCharge[];
  unsaid: CannotSay[];
}

async function askAll(ask: Ask, rows: ChargeAttemptRecord[], lookups: OpenLookup[]): Promise<Said> {
  const all: Said = { found: [], unsaid: [] };
  let attemptNo = Math.max(0, ...rows.map((row) => row.attemptNo));
  for (const lookup of lookups) {
    attemptNo += 1;
    const said = await askProvider(ask, lookup, attemptNo);
    if (said === null) continue;
    if ('answer' in said) all.unsaid.push(said);
    else all.found.push(said);
  }
  return all;
}

/**
 * The host marked calls: no record speaks for a call whose process died, so a
 * charge we do know of is one of the findings, never the end of the asking.
 */
async function answerMarked(ask: Ask, known: {
  rows: ChargeAttemptRecord[];
  created: ChargeAttemptRecord[];
  calls: CallMark;
  stored: StoredCharge | null;
}): Promise<AttemptAnswer> {
  const { rows, calls, stored } = known;
  if (calls.providers.length === 0) return cannotSay('ATTEMPT_UNPROVEN', 'none', 'a call was marked with no provider to ask');
  const said = await askAll(ask, rows, openCalls(rows, ask.question.reference, calls));
  for (const row of known.created) await addCreated(ask, said, row, stored);
  // A created row was read just now; the others still have to prove themselves.
  const others = rows.filter((row) => !known.created.includes(row));
  if (!stored) return answerFrom(ask, others, said);

  const holding = said.found.find(({ snapshot }) => mayHoldMoney(snapshot.status));
  if (holding) return besideDecline(stored, holding);
  const rest = await answerFrom(ask, others, { found: [], unsaid: said.unsaid });
  return rest.answer === 'NO_CHARGE' ? { answer: 'CHARGE', charge: stored } : rest;
}

/** A charge we have a record of is read by its id, unless it was just found or is the stored one. */
async function addCreated(ask: Ask, said: Said, row: ChargeAttemptRecord, stored: StoredCharge | null): Promise<void> {
  const isOfRow = (provider: ProviderName, id: string) => provider === row.provider && id === row.providerChargeId;
  const same = said.found.find((one) => isOfRow(one.provider, one.snapshot.providerChargeId));
  if (same) same.recorded = true;
  if (same || (stored && isOfRow(stored.provider, stored.providerChargeId))) return;
  const read = await readCreated(ask, row);
  if ('answer' in read) said.unsaid.push(read);
  else said.found.push(read);
}

/** The stored charge was declined, and money may be held all the same: for a person, with nothing stored. */
function besideDecline(stored: StoredCharge, { provider, snapshot }: FoundCharge): CannotSay {
  const { providerChargeId: id, status } = snapshot;
  return stored.provider === provider && stored.providerChargeId === id
    ? cannotSay('ATTEMPT_UNPROVEN', provider, `charge ${id} on ${provider} is stored as declined and the provider says ${status}`)
    : cannotSay('MORE_THAN_ONE_CHARGE', provider, `charge ${id} on ${provider} is ${status} beside the stored ${stored.providerChargeId} on ${stored.provider}, which was declined`);
}

/** Only when every provider asked has answered does the absence of a charge count as proof. */
async function answerFrom(ask: Ask, rows: ChargeAttemptRecord[], { found, unsaid }: Said): Promise<AttemptAnswer> {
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
  /** Its attempt is already recorded as having created it. */
  recorded?: true;
}

/** An attempt that, by its own record, left no charge. A stop is not judged here: its lookup has it. */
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

function adopt(ask: Ask, { provider, attemptNo, snapshot, recorded }: FoundCharge): Promise<AttemptAnswer> {
  const context = contextOf(ask, attemptNo);
  return saved(ask, provider, () => recorded
    ? persistCreated(ask.deps, context, provider, snapshot, true)
    : adoptFound(ask.deps, context, provider, snapshot));
}

/** The provider may hold a charge: ask it by reference. `null` is its proof that it holds none, recorded when it answers a stop. */
async function askProvider(ask: Ask, lookup: OpenLookup, attemptNo: number): Promise<FoundCharge | CannotSay | null> {
  const { deps, question } = ask;
  const { provider, reference, stopped, ...times } = lookup;
  const able = await providerToAsk(ask, { provider, reference });
  if ('answer' in able) return able;

  const found = await withExchangeContext({ attempt: attemptNo }, () => probe(able.adapter, question.reference, able.creds, times));
  if (found.result === 'UNSUPPORTED') {
    return cannotSay('LOOKUP_UNSUPPORTED', provider, `provider ${provider} has no lookup by reference`);
  }
  if (found.result === 'PROBE_FAILED') return lookupFailed(provider, found.error);
  if (found.result === 'NOT_CHARGED' || !found.snapshot) {
    // With no stop to answer, a record would read as "tried": the next `charge`
    // under the key would pass this provider by.
    if (stopped) await recordNoCharge(deps, contextOf(ask, attemptNo), provider);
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
async function readCreated(ask: Ask, row: ChargeAttemptRecord): Promise<FoundCharge | CannotSay> {
  const { provider, attemptNo, providerChargeId: id } = row;
  if (!id) return noChargeId(row);
  const able = await providerToAsk(ask, row);
  if ('answer' in able) return able;

  return withExchangeContext({ attempt: attemptNo }, async () => {
    try {
      return { provider, attemptNo, snapshot: withoutFloor(await able.adapter.getCharge(id, able.creds)), recorded: true };
    } catch (error) {
      return lookupFailed(provider, error);
    }
  });
}

/** The attempt's provider, when asking it about this reference means something. */
async function providerToAsk(
  ask: Ask,
  row: Pick<ChargeAttemptRecord, 'provider' | 'reference'>,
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

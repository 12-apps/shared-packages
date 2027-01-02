/**
 * THE MARK A CYCLE CARRIES WHILE ITS PROVIDER IS CALLED (FUT-9789), apart from
 * `cycle-collection.ts`, which sits at its size gate.
 *
 * A charge exists at the provider before anything here knows its id. A process
 * that dies in between leaves no id and no attempt, so the cycle reads as never
 * charged: a plan change then replaces it, and the new cycle is a new key, so
 * the customer pays twice. The mark is written BEFORE the call and says who was
 * about to be called and when, which is what `resolveAttempt` needs to ask.
 */
import type { CycleCollectionDeps } from './cycle-collection';
import {
  ChargeDeclinedError,
  CredentialsError,
  CustomerRequirementsError,
  NoProviderSucceededError,
  UnknownProviderError,
  UnsupportedOperationError,
} from './errors';
import type { ChargeOptions } from './gateway';
import type { ChargeSnapshot, ProviderName } from './types';

/** The calls a cycle is marked with: everyone they may have reached, and when. */
export interface CallMark {
  /** Every provider any of the calls may have used. */
  providers: readonly ProviderName[];
  firstCallAt: Date;
  /** The same as `firstCallAt` only while ONE call was ever marked. */
  lastCallAt: Date;
}

/** Why a cycle may not be marked, so nobody is charged: it closed, or its answer is being written now. */
export type MarkRefusal = 'no-longer-open' | 'being-processed';

/** The host's half: two writes on the cycle's own row. */
export interface CycleCalls {
  /**
   * Save that `providers` are about to be called for the cycle, and answer the
   * whole mark. Right before the provider, after every check that can skip.
   *
   * A mark already there is ADDED TO: its first time stays, the providers are
   * joined, and `lastCallAt` always moves forward, by a millisecond when the
   * clock has not, so two calls never read as one. Refuse, in the same
   * statement, a cycle that may no longer be charged. A throw charges nothing.
   */
  mark(cycleId: string, providers: readonly ProviderName[]): Promise<CallMark | MarkRefusal>;
  /**
   * The call is proven to have charged nothing: remove the mark, but ONLY while
   * the row still carries exactly `mark`. Another call may have been added
   * since. Not called when another call was marked first: nobody knows whether
   * that one is still running. A throw goes to `onClearFailed` and never hides
   * the charge's answer; a mark left behind only makes the next plan change ask.
   */
  clear(cycleId: string, mark: CallMark): Promise<void>;
  /** For your log: `clear` threw, and the mark may have stayed. Its own throw is ignored. */
  onClearFailed?(cycleId: string, error: unknown): void;
}

/** The errors of a charge that mean no provider took money. Any other may be a charge nobody saw answered. */
const NOTHING_CHARGED = [
  ChargeDeclinedError,
  CredentialsError,
  CustomerRequirementsError,
  NoProviderSucceededError,
  UnknownProviderError,
  UnsupportedOperationError,
];

/**
 * Mark the cycle, charge it, and remove the mark when nothing was charged. A
 * refusal comes back as it is, with nobody called. A store with no `calls`
 * charges as it always did, and nobody is asked who would be called. `since` is
 * the moment before the charge.
 *
 * `charge` is given the providers this call was marked with and must send a new
 * charge to no other ({@link onlyThrough}): the chain is read once, for the
 * mark and the walk.
 */
export async function chargeMarked<Charged extends { snapshot: ChargeSnapshot }>(
  store: CycleCollectionDeps['cycles'],
  cycleId: string,
  providersOf: () => Promise<readonly ProviderName[]>,
  charge: (marked?: readonly ProviderName[]) => Promise<Charged>,
): Promise<(Charged & { since: Date }) | MarkRefusal> {
  const { calls } = store;
  const chargeNow = async (marked?: readonly ProviderName[]) => {
    const since = new Date();
    return { ...(await charge(marked)), since };
  };
  if (!calls) return chargeNow();
  const providers = [...(await providersOf())];
  // A mark naming nobody could never be asked about.
  if (providers.length === 0) throw new NoProviderSucceededError([]);
  const mark = await calls.mark(cycleId, providers);
  if (typeof mark === 'string') return mark;

  const clear = async () => {
    if (mark.firstCallAt.getTime() !== mark.lastCallAt.getTime()) return;
    await clearOrTell(calls, cycleId, mark);
  };
  let charged: Charged & { since: Date };
  try {
    charged = await chargeNow(providers);
  } catch (error) {
    if (NOTHING_CHARGED.some((proof) => error instanceof proof)) await clear();
    throw error;
  }
  if (charged.snapshot.status === 'DECLINED') await clear();
  return charged;
}

/**
 * The gateway's options for a charge that calls only `marked`; none for a cycle
 * with no mark. It walks `chain`, the answer `marked` was picked from, so a
 * member left out of the mark is skipped and REPORTED by the walk as always, an
 * unregistered one too, and `only` stops one that became able since. A host that
 * gives no `chain` walks the marked only.
 */
export const onlyThrough = (marked?: readonly ProviderName[], chain = marked): [] | [Pick<ChargeOptions, 'chain' | 'only'>] =>
  (chain ? [{ chain, only: marked }] : []);

/** What the charge answered matters more than a mark that stays, so nothing here throws. */
async function clearOrTell(calls: CycleCalls, cycleId: string, mark: CallMark): Promise<void> {
  try {
    await calls.clear(cycleId, mark);
  } catch (error) {
    try {
      calls.onClearFailed?.(cycleId, error);
    } catch {
      // A broken reporter must not hide a charge.
    }
  }
}

/** Everyone an unpinned charge may reach; a gateway that cannot say is not charged through. */
export async function providersOfCharge(
  { gateway, merchant }: Pick<CycleCollectionDeps, 'gateway' | 'merchant'>,
  question: Parameters<NonNullable<CycleCollectionDeps['gateway']['providersFor']>>[1],
): Promise<readonly ProviderName[]> {
  if (!gateway.providersFor) throw new UnsupportedOperationError('gateway', 'providersFor, which a marked cycle needs');
  return gateway.providersFor(merchant, question);
}
